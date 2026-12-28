import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed } from '../setup/guarded.ts';

/** The audit entity of the tenant-wide agenda settings. */
export const TENANT_ENTITY = 'tenant_agenda';
const PATH = '/api/agenda/near-visits';
const nearSchema = z.object({ enabled: z.boolean() }).strict();

/** H-274: the assistant offers first the times beside the visits already booked. */
export function registerNearVisitsRoute(app: FastifyInstance): void {
  app.put(PATH, { preHandler: requireTenant(Permission.agendaManage) }, saveNearVisits);
}

async function saveNearVisits(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, nearSchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const data = { offerNearVisits: body.enabled };
  return tenant.withTenant(async (tx) => {
    await tx.tenant.update({ where: { id: tenant.tenantId }, data });
    await audit(tx, tenant, {
      entity: TENANT_ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      after: data,
    });
    return data;
  });
}
