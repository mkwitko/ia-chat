import { recentOpsEvents } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import { notFound } from '../setup/guarded.ts';
import { auditOperator, OperatorAction } from './grants.ts';
import { grantCourtesy } from './courtesy.ts';
import { isOperator, requireOperator } from './operator-guard.ts';
import { funnelOf } from './funnel.ts';
import { metaOverview } from './meta-overview.ts';
import { logQuerySchema, readLogs } from './logs.ts';
import { clientRows } from './overview.ts';
import { tenantConversations } from './tenant-conversations.ts';

const BASE = '/api/operator';
const GUARD_MISSING = 'operator guard missing';
const paramsSchema = z.object({ tenantId: z.uuid() });

/** E-27: platform operator area (guarded by OPERATOR_EMAILS) and the tenant owner's view of grants. */
export function registerOperatorRoutes(app: FastifyInstance): void {
  const preHandler = requireOperator;
  app.get(`${BASE}/me`, async (request) => ({ operator: await isOperator(request) }));
  app.get(`${BASE}/clients`, { preHandler }, listClients);
  app.get(`${BASE}/funnel`, { preHandler }, (request) => funnelOf(request.server.db));
  app.get(`${BASE}/meta-usage`, { preHandler }, (request) =>
    metaOverview(request.server.db, new Date()),
  );
  app.get(`${BASE}/problems`, { preHandler }, (request) => recentOpsEvents(request.server.db));
  app.post(`${BASE}/tenants/:tenantId/open`, { preHandler }, openPanel);
  app.get(`${BASE}/logs`, { preHandler }, listLogs);
  app.get(`${BASE}/tenants/:tenantId/conversations`, { preHandler }, readConversations);
  app.put(`${BASE}/tenants/:tenantId/quality-review`, { preHandler }, setQualityReview);
  app.put(`${BASE}/tenants/:tenantId/courtesy`, { preHandler }, grantCourtesy);
}

/** All clients, or one with `?tenantId=` (a quick refresh of a single row). */
function listClients(request: FastifyRequest) {
  const { tenantId } = z.object({ tenantId: z.uuid().optional() }).parse(request.query);
  return clientRows(request.server.db, new Date(), tenantId);
}

function operatorOf(request: FastifyRequest) {
  // requireOperator runs first; reaching here without it is a wiring bug.
  if (!request.operator) throw new Error(GUARD_MISSING);
  return request.operator;
}

function invalid(reply: FastifyReply) {
  return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
}

/** H-209: one audit row each time the operator opens a client's panel (no grant needed). */
async function openPanel(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  if (!params.success) return invalid(reply);
  const { tenantId } = params.data;
  const { db } = request.server;
  if (!(await db.client.tenant.findUnique({ where: { id: tenantId } }))) return notFound(reply);
  const operatorId = operatorOf(request).userId;
  await db.withTenant(tenantId, (tx) =>
    auditOperator(tx, {
      tenantId,
      operatorId,
      action: OperatorAction.tenantRead,
      details: { resource: 'panel' },
    }),
  );
  return { opened: true };
}

async function listLogs(request: FastifyRequest, reply: FastifyReply) {
  const query = logQuerySchema.safeParse(request.query);
  if (!query.success) return invalid(reply);
  return readLogs(request.server.db, query.data);
}

/** Per-conversation debug data (ids and numbers, no content); the read is audited. */
async function readConversations(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  if (!params.success) return invalid(reply);
  const { tenantId } = params.data;
  const operatorId = operatorOf(request).userId;
  return request.server.db.withTenant(tenantId, async (tx) => {
    await auditOperator(tx, {
      tenantId,
      operatorId,
      action: OperatorAction.tenantRead,
      details: { resource: 'conversations' },
    });
    return tenantConversations(tx, new Date());
  });
}

const qualityReviewSchema = z.object({ enabled: z.boolean() }).strict();

/** H-79: the weekly review by the judge model costs Neurons, so only the operator turns it on. */
async function setQualityReview(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  const input = qualityReviewSchema.safeParse(request.body);
  if (!params.success || !input.success) return invalid(reply);
  const { tenantId } = params.data;
  const { db } = request.server;
  if (!(await db.client.tenant.findUnique({ where: { id: tenantId } }))) return notFound(reply);
  const { enabled } = input.data;
  await db.client.tenant.update({
    where: { id: tenantId },
    data: { qualityReviewEnabled: enabled },
  });
  const operatorId = operatorOf(request).userId;
  await db.withTenant(tenantId, (tx) =>
    auditOperator(tx, {
      tenantId,
      operatorId,
      action: OperatorAction.qualityReview,
      details: { enabled },
    }),
  );
  return { enabled };
}
