import {
  LEAD_FOLLOW_UP_DEFAULT_DAYS,
  LEAD_FOLLOW_UP_DEFAULT_TEXT,
  LEAD_FOLLOW_UP_MAX_DAYS,
  LEAD_FOLLOW_UP_MAX_TEXT,
  LEAD_FOLLOW_UP_MIN_DAYS,
  Feature,
} from '@app/core';
import { featureStateIn, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { registerRecoveryRoutes } from './recovery-routes.ts';

// M-10: the wait and approved text for the lead follow-up. Saving a text is approving it; nothing
// goes out without one. On/off is the feature lead_follow_up in Recursos (H-56), shown here.

const PATH = '/api/growth/lead-follow-up';
const ENTITY = 'lead_follow_up';
const SELECT = { leadFollowUpDays: true, leadFollowUpText: true } as const;

const bodySchema = z
  .object({
    days: z.int().min(LEAD_FOLLOW_UP_MIN_DAYS).max(LEAD_FOLLOW_UP_MAX_DAYS),
    /** The text the owner read and approved. */
    text: z.string().trim().min(1).max(LEAD_FOLLOW_UP_MAX_TEXT),
  })
  .strict();

interface Row {
  leadFollowUpDays: number;
  leadFollowUpText: string | null;
}

const viewOf = (row: Row) => ({
  days: row.leadFollowUpDays,
  /** Null until the owner approves one. */
  text: row.leadFollowUpText,
  defaultText: LEAD_FOLLOW_UP_DEFAULT_TEXT,
  defaultDays: LEAD_FOLLOW_UP_DEFAULT_DAYS,
});

async function viewIn(tx: Tx, tenantId: string) {
  const row = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: SELECT });
  return { ...viewOf(row), feature: await featureStateIn(tx, tenantId, Feature.leadFollowUp) };
}

export function registerLeadFollowUpRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
  // JOR-05: the text per reason lives beside the generic one (same screen, same switch).
  registerRecoveryRoutes(app);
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
    const before = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: SELECT,
    });
    await tx.tenant.update({
      where: { id: tenant.tenantId },
      data: { leadFollowUpDays: body.days, leadFollowUpText: body.text },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: viewOf(before),
      after: body,
    });
    return viewIn(tx, tenant.tenantId);
  });
}
