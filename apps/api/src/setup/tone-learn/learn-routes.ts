import { HEALTH_URGENCY_TERMS } from '@app/agent';
import { TONE_LIMITS } from '@app/core';
import type { AiGateway } from '@app/ai';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../../auth/access.ts';
import { requireTenant } from '../../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../../http.ts';
import { createTurnLimiter } from '../../simulator/turn-limiter.ts';
import { parsed, tenantOf } from '../guarded.ts';
import { learnStyle, MIN_SAMPLE } from './learn.ts';
import { contactNamesOf, ownerMessagesOf, selectMessages } from './select.ts';

// H-70, "Aprender com as minhas conversas": a proposal of the owner's style, from their own
// messages in chosen conversations and/or pasted ones. Saves nothing; logs no message content.

export const LEARN_PATH = '/api/tone/learn';
const UNKNOWN = 'unknown';
const LEARN_FAILED = 'tone learning failed';
const MAX_CONVERSATIONS = 20;
const MAX_PASTED = 40;

const bodySchema = z
  .object({
    conversationIds: z.array(z.uuid()).max(MAX_CONVERSATIONS).default([]),
    pasted: z.array(z.string().trim().min(1).max(TONE_LIMITS.example)).max(MAX_PASTED).default([]),
  })
  .strict()
  .refine((body) => body.conversationIds.length + body.pasted.length > 0);

export function registerToneLearnRoutes(
  app: FastifyInstance,
  { gateway }: { gateway: AiGateway | undefined },
): void {
  const limiter = createTurnLimiter();
  app.post(
    LEARN_PATH,
    { preHandler: requireTenant(Permission.assistantManage) },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const input = parsed(request, reply, bodySchema);
      if (!input) return reply;
      if (!gateway) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.suggestOff });
      if (!limiter.take(input.tenant.tenantId))
        return reply.code(HttpStatus.tooManyRequests).send({ error: ErrorCode.rateLimited });
      return learn(request, reply, { gateway, body: input.body });
    },
  );
}

async function learn(
  request: FastifyRequest,
  reply: FastifyReply,
  { gateway, body }: { gateway: AiGateway; body: z.infer<typeof bodySchema> },
) {
  const tenant = tenantOf(request);
  try {
    const { owned, contactNames } = await tenant.withTenant(async (tx) => ({
      owned: await ownerMessagesOf(tx, body.conversationIds),
      contactNames: await contactNamesOf(tx),
    }));
    const sample = selectMessages({
      messages: [...owned, ...body.pasted],
      contactNames,
      urgencyTerms: HEALTH_URGENCY_TERMS,
    });
    const proposal = await learnStyle(
      { tenantId: tenant.tenantId, gateway },
      { sample, contactNames },
    );
    return { proposal, used: sample.length, needed: MIN_SAMPLE };
  } catch (error) {
    // The error name only: provider errors may carry the generated text.
    request.log.warn({ error: error instanceof Error ? error.name : UNKNOWN }, LEARN_FAILED);
    return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.suggestFailed });
  }
}
