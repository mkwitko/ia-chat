import { Feature, RETURN_DEFAULT_DAYS, returnAfterDaysSchema } from '@app/core';
import { featureStateIn, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// H-104: the days after the last attended visit before the return alert, one value for the whole
// business. On/off is the feature return_alert, switched on the Mensagens automáticas card.

const PATH = '/api/growth/return-alert';
const ENTITY = 'return_alert';

const bodySchema = z.object({ days: returnAfterDaysSchema }).strict();

async function viewIn(tx: Tx, tenantId: string) {
  const { returnAfterDays } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { returnAfterDays: true },
  });
  return {
    days: returnAfterDays,
    defaultDays: RETURN_DEFAULT_DAYS,
    feature: await featureStateIn(tx, tenantId, Feature.returnAlert),
  };
}

export function registerReturnAlertRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
}

async function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant((tx) => viewIn(tx, tenant.tenantId));
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    const before = await viewIn(tx, tenant.tenantId);
    await tx.tenant.update({
      where: { id: tenant.tenantId },
      data: { returnAfterDays: body.days },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: { days: before.days },
      after: body,
    });
    return viewIn(tx, tenant.tenantId);
  });
}
