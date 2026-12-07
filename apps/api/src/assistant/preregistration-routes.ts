import { PREREG_FIELDS, type PreregField } from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// H-110, spec 10 "Assistente": which administrative fields the assistant may ask a new patient.
// The on/off is the feature `patient_preregistration` (Recursos); this only holds the field list.

export const PREREGISTRATION_PATH = '/api/assistant/preregistration';
const ENTITY = 'preregistration_fields';

const bodySchema = z
  .object({
    fields: z
      .array(z.enum(PREREG_FIELDS as [PreregField, ...PreregField[]]))
      .max(PREREG_FIELDS.length),
  })
  .strict();

export function registerPreregistrationRoutes(app: FastifyInstance): void {
  app.get(PREREGISTRATION_PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PREREGISTRATION_PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
}

function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const row = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { preregistrationFields: true },
    });
    return { fields: row.preregistrationFields };
  });
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const fields = PREREG_FIELDS.filter((field) => body.fields.includes(field));
  return tenant.withTenant(async (tx) => {
    const where = { id: tenant.tenantId };
    const before = await tx.tenant.findUniqueOrThrow({
      where,
      select: { preregistrationFields: true },
    });
    await tx.tenant.update({ where, data: { preregistrationFields: fields } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: { fields: before.preregistrationFields },
      after: { fields },
    });
    return { fields };
  });
}
