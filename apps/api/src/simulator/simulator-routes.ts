import { SCENARIOS, simulateTurn, SimRole, type SimulationRequest } from '@app/agent';
import { Formality } from '@app/core';
import type { AiGateway } from '@app/ai';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireAi } from '../billing/ai-gate.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import {
  createTurnLimiter,
  SIMULATOR_TURNS_PER_DAY,
  SIMULATOR_TURNS_PER_HOUR,
} from './turn-limiter.ts';

export const SIMULATOR_PATH = '/api/simulator';
/** H-129: the fixed scenarios; the panel runs each turn through SIMULATOR_PATH. */
export const SCENARIOS_PATH = '/api/simulator/scenarios';
/** ai_usage.task prefix of every simulator call. */
export const SIMULATOR_USAGE_PREFIX = 'simulator';

const COMPARE_TURNS = 2;
const MAX_MESSAGES = 40;
const MAX_TEXT = 1_000;

const bodySchema = z
  .object({
    messages: z
      .array(
        z.object({ role: z.enum(SimRole), text: z.string().trim().min(1).max(MAX_TEXT) }).strict(),
      )
      .min(1)
      .max(MAX_MESSAGES)
      .refine((messages) => messages.at(-1)?.role === SimRole.patient),
    /** Spec 10: run the same question in both formalities (counts as two turns). */
    compare: z.boolean().default(false),
  })
  .strict();

/**
 * Spec 10, "Simulador": a test chat with the configured assistant. Reads the tenant's data,
 * writes no conversation or message, queues nothing and never reaches a channel; the only
 * write is the AI usage row (tagged `simulator:`). Without a gateway (no AI key) it is off.
 */
export function registerSimulatorRoutes(
  app: FastifyInstance,
  { gateway }: { gateway: AiGateway | undefined },
): void {
  const limiter = createTurnLimiter(Date.now, SIMULATOR_TURNS_PER_HOUR, SIMULATOR_TURNS_PER_DAY);
  app.get(SCENARIOS_PATH, { preHandler: requireTenant(Permission.assistantRead) }, () => ({
    scenarios: SCENARIOS,
  }));
  app.post(
    SIMULATOR_PATH,
    { preHandler: requireAi(Permission.assistantRead) },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = bodySchema.safeParse(request.body);
      const tenant = request.tenant;
      if (!body.success || !tenant)
        return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
      if (!gateway)
        return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.simulatorOff });
      const turns = body.data.compare ? COMPARE_TURNS : 1;
      for (let taken = 0; taken < turns; taken += 1)
        if (!limiter.take(tenant.tenantId))
          return reply.code(HttpStatus.tooManyRequests).send({ error: ErrorCode.rateLimited });
      const deps = { db: request.server.db, gateway };
      const { messages } = body.data;
      if (!body.data.compare) return simulateTurn(deps, { tenantId: tenant.tenantId, messages });
      return compareFormality(deps, { tenantId: tenant.tenantId, messages });
    },
  );
}

/** The same chat answered once formal and once informal; the saved tone is not touched. */
async function compareFormality(
  deps: Parameters<typeof simulateTurn>[0],
  request: Omit<SimulationRequest, 'formality'>,
) {
  const [formal, informal] = await Promise.all([
    simulateTurn(deps, { ...request, formality: Formality.formal }),
    simulateTurn(deps, { ...request, formality: Formality.informal }),
  ]);
  return { comparison: { formal, informal } };
}
