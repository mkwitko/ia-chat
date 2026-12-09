import { Task, type AiGateway } from '@app/ai';
import { isInsightQuery, runInsight, type InsightQuery, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission, roles } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { requireAi } from '../billing/ai-gate.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { Period, periodRange } from '../period.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import {
  INSIGHT_INSTRUCTIONS,
  insightInput,
  insightPickSchema,
  type InsightPick,
  MAX_QUESTION,
  NO_MATCH,
} from './insight-prompt.ts';

// JOR-06 (H-133), "Perguntar" in Resultados: a catalog question answered from SQL. The free text
// box asks the `insight_question` route only for `{queryId, period}`; nothing else it says is used.

const ASK_PATH = '/api/insights/ask';
const ONE_PATH = '/api/insights/:queryId';
const UNKNOWN = 'unknown';

const periodQuery = z.object({ period: z.enum(Period).default(Period.month) });
const askSchema = z.object({ text: z.string().trim().min(1).max(MAX_QUESTION) }).strict();

/** H-133: names only for a member who may read customers. */
const seesNames = (tenant: TenantContext) =>
  roles[tenant.role].authorize(Permission.customersRead).success;

/** Runs one catalog question for the request's tenant and period. */
export function answerFor(tenant: TenantContext, queryId: InsightQuery, period: Period) {
  const now = new Date();
  return tenant.withTenant(async (tx: Tx) => {
    const { timezone } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { timezone: true },
    });
    const range = periodRange(period, now, timezone);
    const input = { range, now, timezone, withNames: seesNames(tenant) };
    return { period, answer: await runInsight(tx, queryId, input) };
  });
}

export function registerInsightRoutes(
  app: FastifyInstance,
  deps: { gateway: AiGateway | undefined },
): void {
  app.get<{ Params: { queryId: string } }>(
    ONE_PATH,
    { preHandler: requireTenant(Permission.resultsRead) },
    one,
  );
  app.post(ASK_PATH, { preHandler: requireAi(Permission.resultsRead) }, (request, reply) =>
    ask(deps.gateway, request, reply),
  );
}

function one(request: FastifyRequest<{ Params: { queryId: string } }>, reply: FastifyReply) {
  const { queryId } = request.params;
  const query = periodQuery.safeParse(request.query);
  if (!isInsightQuery(queryId) || !query.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  return answerFor(tenantOf(request), queryId, query.data.period);
}

async function ask(gateway: AiGateway | undefined, request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, askSchema);
  if (!input) return reply;
  if (!gateway) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.suggestOff });
  let pick: InsightPick;
  try {
    pick = await gateway.extract({
      tenantId: input.tenant.tenantId,
      task: Task.insightQuestion,
      instructions: INSIGHT_INSTRUCTIONS,
      input: insightInput(input.body.text),
      schema: insightPickSchema,
    });
  } catch (error) {
    // The error name only: provider errors may carry the question.
    const name = error instanceof Error ? error.name : UNKNOWN;
    request.log.warn({ insightError: name }, 'insight question failed');
    return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.suggestFailed });
  }
  // Not in the catalog: nothing is queried; the screen lists the questions it knows.
  if (pick.queryId === NO_MATCH) return { understood: false };
  return { understood: true, ...(await answerFor(input.tenant, pick.queryId, pick.period)) };
}
