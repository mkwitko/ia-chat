import { clientPreferencesSchema } from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed } from '../setup/guarded.ts';
import { registerFactRoutes } from './facts-routes.ts';

// H-80 (spec 10, "Cliente"): how to call the client and the preferred period and weekdays. The
// assistant reads these (never the private note) to address the client and rank free slots.
// PUT /api/customers/:id/preferences { callName, preferredPeriod, preferredWeekdays }

const ITEM_PATH = '/api/customers/:id/preferences';
const ENTITY = 'contact';
const idParams = z.object({ id: z.uuid() });

export function registerPreferenceRoutes(app: FastifyInstance): void {
  app.put(ITEM_PATH, { preHandler: requireTenant(Permission.customersUpdate) }, save);
  registerFactRoutes(app); // JOR-03 (H-127): what the client said
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, clientPreferencesSchema);
  const params = idParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant } = input;
  const { returningClient, ...preferences } = input.body;
  const data = { ...preferences, ...(returningClient === undefined ? {} : { returningClient }) };
  const done = await tenant.withTenant(async (tx) => {
    // RLS: another tenant's client is simply not found.
    const updated = await tx.contact.updateMany({ where: { id: params.data.id }, data });
    if (updated.count === 0) return false;
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: params.data.id,
      action: AuditAction.update,
      after: { preferencesChanged: true },
    });
    return true;
  });
  return done ? { updated: true } : notFound(reply);
}
