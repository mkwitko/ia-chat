import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';

// H-284: the "Já é meu cliente" mark on its own, for the settings chat: who there is, by name
// and phone, and the mark of one client.
// GET /api/customers/returning; PUT /api/customers/returning { contactId, returning }

const PATH = '/api/customers/returning';
const ENTITY = 'contact';
const markSchema = z.object({ contactId: z.uuid(), returning: z.boolean() }).strict();

export function registerReturningRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.customersRead) }, list);
  app.put(PATH, { preHandler: requireTenant(Permission.customersUpdate) }, mark);
}

async function list(request: FastifyRequest) {
  const contacts = await tenantOf(request).withTenant((tx) =>
    tx.contact.findMany({
      where: { OR: [{ name: { not: null } }, { phoneE164: { not: null } }] },
      select: { id: true, name: true, phoneE164: true, returningClient: true },
      orderBy: { name: 'asc' },
    }),
  );
  return {
    clients: contacts.map(({ id, name, phoneE164, returningClient }) => ({
      id,
      name,
      phone: phoneE164,
      returning: returningClient,
    })),
  };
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
