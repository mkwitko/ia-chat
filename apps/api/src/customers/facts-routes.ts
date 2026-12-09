import { FactKind } from '@app/core';
import { confirmContactFact, listContactFacts, removeContactFact, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';

// JOR-03 (H-127, spec 10, "Cliente"): what the client said about himself (period, days, service
// of interest), with origin and date. The owner removes it or confirms it (period and days become
// the file's preferences; the service becomes his, with no expiry). Values are never audited.
// GET    /api/customers/:id/facts               -> { facts: [...] }
// DELETE /api/customers/:id/facts/:kind         -> { facts: [...] }
// POST   /api/customers/:id/facts/:kind/confirm -> { facts: [...] }

const PATH = '/api/customers/:id/facts';
const ITEM_PATH = `${PATH}/:kind`;
const ENTITY = 'contact_fact';

const params = z.object({ id: z.uuid() });
const itemParams = z.object({ id: z.uuid(), kind: z.enum(FactKind) });

export function registerFactRoutes(app: FastifyInstance): void {
  const change = { preHandler: requireTenant(Permission.customersUpdate) };
  app.get(PATH, { preHandler: requireTenant(Permission.customersRead) }, list);
  app.delete(ITEM_PATH, change, (request, reply) => decide(request, reply, AuditAction.remove));
  app.post(`${ITEM_PATH}/confirm`, change, (request, reply) =>
    decide(request, reply, AuditAction.update),
  );
}

async function factsOf(tx: Tx, contactId: string) {
  const contact = await tx.contact.findUnique({ where: { id: contactId }, select: { id: true } });
  if (!contact) return null;
  const facts = await listContactFacts(tx, contactId, new Date());
  return facts.map((fact) => ({
    kind: fact.kind,
    source: fact.source,
    period: fact.period,
    weekdays: fact.weekdays,
    serviceName: fact.serviceName,
    saidAt: fact.updatedAt,
    confirmedAt: fact.confirmedAt,
  }));
}

async function list(request: FastifyRequest, reply: FastifyReply) {
  const id = params.safeParse(request.params);
  if (!id.success) return notFound(reply);
  const facts = await tenantOf(request).withTenant((tx) => factsOf(tx, id.data.id));
  return facts ? { facts } : notFound(reply);
}

type Decision = typeof AuditAction.remove | typeof AuditAction.update;

async function decide(request: FastifyRequest, reply: FastifyReply, action: Decision) {
  const ids = itemParams.safeParse(request.params);
  if (!ids.success) return notFound(reply);
  const tenant = tenantOf(request);
  const { id: contactId, kind } = ids.data;
  const facts = await tenant.withTenant(async (tx) => {
    // RLS: another tenant's fact is simply not found.
    const done =
      action === AuditAction.remove
        ? await removeContactFact(tx, { contactId, kind })
        : await confirmContactFact(tx, { contactId, kind, now: new Date() });
    if (!done) return null;
    await audit(tx, tenant, { entity: ENTITY, entityId: contactId, action, after: { kind } });
    return factsOf(tx, contactId);
  });
  return facts ? { facts } : notFound(reply);
}
