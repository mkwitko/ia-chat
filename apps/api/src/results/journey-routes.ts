import { InsightQuery, runInsight } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { Period, periodRange } from '../period.ts';
import { tenantOf } from '../setup/guarded.ts';

// JOR-06, Resultados › "Jornada": the journey questions of the catalog (H-133) for one period, in
// one transaction. Counts only; no names here.

const PATH = '/api/results/journey';
const query = z.object({ period: z.enum(Period).default(Period.month) });

export const JOURNEY_QUERIES = [
  InsightQuery.conversionByStage,
  InsightQuery.abandonmentByStage,
  InsightQuery.leadsByService,
  InsightQuery.bookingsBySource,
  InsightQuery.occupancyByDayPeriod,
  InsightQuery.unansweredQuestions,
] as const;

export function registerJourneyRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.resultsRead) }, journey);
}

function journey(request: FastifyRequest, reply: FastifyReply) {
  const parsedQuery = query.safeParse(request.query);
  if (!parsedQuery.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const tenant = tenantOf(request);
  const { period } = parsedQuery.data;
  const now = new Date();
  return tenant.withTenant(async (tx) => {
    const { timezone } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { timezone: true },
    });
    const input = { range: periodRange(period, now, timezone), now, timezone, withNames: false };
    const answers = [];
    for (const id of JOURNEY_QUERIES) answers.push(await runInsight(tx, id, input));
    return { period, answers };
  });
}
