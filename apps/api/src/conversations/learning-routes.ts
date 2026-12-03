import { TONE_LIMITS } from '@app/core';
import { FailureKind, KnowledgeSource, MessageAuthor, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import {
  answerMessage,
  cleanText,
  learnDraft,
  namesToMask,
  type AnswerMessage,
} from './learning.ts';

// H-79 (spec 10, "Conversa"): "Salvar como resposta do assistente" on the professional's reply and
// "Resposta errada" on the assistant's. GET gives the anonymized draft to review; POST saves what
// the professional confirmed as a knowledge item and/or a tone example, and the rating's reason.

export const LEARNING_PATH = '/api/conversations/:id/messages/:messageId/learning';
const MAX_QUESTION = 300;
const MAX_ANSWER = 2000;
const KNOWLEDGE_ENTITY = 'knowledge_item';
const TONE_ENTITY = 'professional_tone';
const RATING_ENTITY = 'answer_rating';

export const SaveAs = { knowledge: 'knowledge', tone: 'tone', none: 'none' } as const;
export type SaveAs = (typeof SaveAs)[keyof typeof SaveAs];

const paramsSchema = z.object({ id: z.uuid(), messageId: z.uuid() });
const bodySchema = z
  .object({
    question: z.string().trim().max(MAX_QUESTION).default(''),
    answer: z.string().trim().max(MAX_ANSWER).default(''),
    saveAs: z.enum(SaveAs),
    reason: z.enum(FailureKind).optional(),
  })
  .strict()
  .refine((body) => body.saveAs !== SaveAs.knowledge || (body.question && body.answer))
  .refine((body) => body.saveAs !== SaveAs.tone || body.answer.length <= TONE_LIMITS.example)
  .refine((body) => body.saveAs !== SaveAs.tone || body.answer);
type Body = z.infer<typeof bodySchema>;

export function registerLearningRoutes(app: FastifyInstance): void {
  const manage = { preHandler: requireTenant(Permission.assistantManage) };
  app.get(LEARNING_PATH, manage, readDraft);
  app.post(LEARNING_PATH, manage, save);
}

async function readDraft(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const ids = { conversationId: params.data.id, messageId: params.data.messageId };
  const draft = await tenantOf(request).withTenant(async (tx) => {
    const message = await answerMessage(tx, ids);
    return message ? learnDraft(tx, message) : null;
  });
  return draft ?? notFound(reply);
}

const Outcome = {
  saved: 'saved',
  notFound: 'not_found',
  health: 'health',
  toneFull: 'tone_full',
} as const;
type Outcome = (typeof Outcome)[keyof typeof Outcome];

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  const params = paramsSchema.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const ids = { conversationId: params.data.id, messageId: params.data.messageId };
  const outcome = await input.tenant.withTenant(async (tx) => {
    const message = await answerMessage(tx, ids);
    // A reason rates the assistant's answer only.
    if (!message || (input.body.reason && message.author !== MessageAuthor.ai))
      return Outcome.notFound;
    return apply(tx, { tenant: input.tenant, message, body: input.body });
  });
  return respond(reply, outcome);
}

function respond(reply: FastifyReply, outcome: Outcome) {
  switch (outcome) {
    case Outcome.saved:
      return { ok: true };
    case Outcome.notFound:
      return notFound(reply);
    case Outcome.health:
      return reply.code(HttpStatus.unprocessable).send({ error: ErrorCode.healthContent });
    case Outcome.toneFull:
      return reply.code(HttpStatus.conflict).send({ error: ErrorCode.toneFull });
    default: {
      const unknown: never = outcome;
      return unknown;
    }
  }
}

interface Apply {
  tenant: TenantContext;
  message: AnswerMessage;
  body: Body;
}

async function apply(tx: Tx, { tenant, message, body }: Apply): Promise<Outcome> {
  const names = await namesToMask(tx);
  const question = cleanText(body.question, names);
  const answer = cleanText(body.answer, names);
  if (question.health || answer.health) return Outcome.health;
  if (body.reason) await rate(tx, { tenant, message, reason: body.reason });
  if (body.saveAs === SaveAs.knowledge)
    await saveKnowledge(tx, tenant, { question: question.text, answer: answer.text });
  if (body.saveAs === SaveAs.tone && !(await saveToneExample(tx, tenant, answer.text)))
    return Outcome.toneFull;
  return Outcome.saved;
}

async function rate(
  tx: Tx,
  {
    tenant,
    message,
    reason,
  }: { tenant: TenantContext; message: AnswerMessage; reason: FailureKind },
) {
  const { tenantId } = tenant;
  const rating = await tx.answerRating.upsert({
    where: { tenantId_messageId: { tenantId, messageId: message.id } },
    create: { tenantId, conversationId: message.conversationId, messageId: message.id, reason },
    update: { reason },
  });
  await audit(tx, tenant, {
    entity: RATING_ENTITY,
    entityId: rating.id,
    action: AuditAction.create,
    after: { reason },
  });
}

async function saveKnowledge(
  tx: Tx,
  tenant: TenantContext,
  item: { question: string; answer: string },
) {
  const created = await tx.knowledgeItem.create({
    data: { ...item, tenantId: tenant.tenantId, source: KnowledgeSource.correction },
  });
  await audit(tx, tenant, {
    entity: KNOWLEDGE_ENTITY,
    entityId: created.id,
    action: AuditAction.create,
    after: item,
  });
}

/** Appends to the examples of the professional the assistant speaks for; false when full. */
async function saveToneExample(tx: Tx, tenant: TenantContext, example: string): Promise<boolean> {
  const professional = await tx.professional.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!professional) return false;
  const examples = professional.messageExamples;
  if (examples.includes(example)) return true;
  if (examples.length >= TONE_LIMITS.examples) return false;
  await tx.professional.update({
    where: { id: professional.id },
    data: { messageExamples: [...examples, example] },
  });
  await audit(tx, tenant, {
    entity: TONE_ENTITY,
    entityId: professional.id,
    action: AuditAction.update,
    after: { addedExample: example },
  });
  return true;
}
