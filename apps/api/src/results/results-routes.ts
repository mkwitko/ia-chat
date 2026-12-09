import type { AiGateway } from '@app/ai';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { Period } from '../period.ts';
import { tenantOf } from '../setup/guarded.ts';
import { registerInsightRoutes } from '../insights/insight-routes.ts';
import { registerJourneyRoutes } from './journey-routes.ts';
import { registerReportRoutes } from './report-routes.ts';
import { registerQualityRoutes } from './quality-routes.ts';
import { readResults } from './results-view.ts';

const PATH = '/api/results';
const query = z.object({ period: z.enum(Period).default(Period.month) });

/** Spec 10, "Resultados do mês": the pilot's numbers from real rows; "Perguntar" calls the model. */
export function registerResultsRoutes(
  app: FastifyInstance,
  deps: { gateway: AiGateway | undefined },
): void {
  app.get(PATH, { preHandler: requireTenant(Permission.resultsRead) }, results);
  registerReportRoutes(app);
  registerQualityRoutes(app);
  registerJourneyRoutes(app);
  registerInsightRoutes(app, deps);
}

function results(request: FastifyRequest, reply: FastifyReply) {
  const parsedQuery = query.safeParse(request.query);
  if (!parsedQuery.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const tenant = tenantOf(request);
  return tenant.withTenant((tx) =>
    readResults(tx, {
      tenantId: tenant.tenantId,
      period: parsedQuery.data.period,
      now: new Date(),
    }),
  );
}
