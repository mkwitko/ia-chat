import { Feature } from '@app/core';
import { featureEnabledIn, loadFacts, PipelineStage, stageOf, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';

// H-284, H-286: for the settings chat, who there is with what it may change in each file, and the
// "Já é meu cliente" mark of one client. The list never goes to the model.
// GET /api/customers/returning; PUT /api/customers/returning { contactId, returning }

const PATH = '/api/customers/returning';
const ENTITY = 'contact';
const markSchema = z.object({ contactId: z.uuid(), returning: z.boolean() }).strict();

export function registerReturningRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.customersRead) }, list);
  app.put(PATH, { preHandler: requireTenant(Permission.customersUpdate) }, mark);
}

const FIELDS = {
  id: true,
  name: true,
  email: true,
  origin: true,
  callName: true,
  preferredPeriod: true,
  preferredWeekdays: true,
} as const;

function list(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const crm = await featureEnabledIn(tx, tenant.tenantId, Feature.crm);
    const contacts = await tx.contact.findMany({
      where: { OR: [{ name: { not: null } }, { phoneE164: { not: null } }] },
      select: {
        ...FIELDS,
        phoneE164: true,
        returningClient: true,
        tags: true,
        lostReason: true,
        optOutAt: true,
      },
      orderBy: { name: 'asc' },
    });
    const lost = await lostClients(tx);
    const packages = await packagesByClient(tx);
    return {
      clients: contacts.map(({ phoneE164, returningClient, optOutAt, ...contact }) => ({
        ...contact,
        phone: phoneE164,
        returning: returningClient,
        tags: crm ? contact.tags : [],
        // An outdated "perdido" keeps its reason in the row: only the stage in effect counts.
        lostReason: lost.has(contact.id) ? contact.lostReason : null,
        optedOut: optOutAt !== null,
        packages: packages.get(contact.id) ?? [],
      })),
    };
  });
}

async function lostClients(tx: Tx): Promise<Set<string>> {
  const now = new Date();
  const facts = await loadFacts(tx);
  const lost = facts.filter((row) => stageOf(row, now) === PipelineStage.lost);
  return new Set(lost.map((row) => row.contactId));
}

interface Owned {
  id: string;
  name: string;
  sessions: number;
  used: number;
}

/** What each client bought, oldest first, with the sessions used. */
async function packagesByClient(tx: Tx): Promise<Map<string, Owned[]>> {
  const rows = await tx.clientPackage.findMany({
    orderBy: [{ purchasedOn: 'asc' }, { createdAt: 'asc' }],
    include: { entries: { select: { delta: true } } },
  });
  const byClient = Map.groupBy(rows, (row) => row.contactId);
  return new Map(
    [...byClient].map(([contactId, own]) => [
      contactId,
      own.map(({ id, name, sessions, entries }) => ({
        id,
        name,
        sessions,
        used: entries.reduce((sum, { delta }) => sum + delta, 0),
      })),
    ]),
  );
}

async function mark(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, markSchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const done = await tenant.withTenant(async (tx) => {
    // RLS: another tenant's client is simply not found.
    const { count } = await tx.contact.updateMany({
      where: { id: body.contactId },
      data: { returningClient: body.returning },
    });
    if (count === 0) return false;
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: body.contactId,
      action: AuditAction.update,
      after: { returningClient: body.returning },
    });
    return true;
  });
  return done ? { updated: true } : notFound(reply);
}
