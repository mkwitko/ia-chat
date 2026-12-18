import {
  REVIEW_DEFAULT_DELAY_HOURS,
  REVIEW_MAX_DELAY_HOURS,
  REVIEW_MIN_DELAY_HOURS,
  parseBusinessProfile,
  Feature,
} from '@app/core';
import { featureStateIn, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { registerReturnAlertRoutes } from './return-alert-routes.ts';

// M-12: the delay of the review request after "Compareceu". Nothing goes out without the Google
// review link of the business profile (M-04). On/off is the feature review_request in Recursos
// (H-56), shown here.

const PATH = '/api/growth/review-request';
const ENTITY = 'review_request';
const SELECT = {
  reviewRequestDelayHours: true,
  businessProfile: true,
} as const;

const bodySchema = z
  .object({
    delayHours: z.int().min(REVIEW_MIN_DELAY_HOURS).max(REVIEW_MAX_DELAY_HOURS),
  })
  .strict();

interface Row {
  reviewRequestDelayHours: number;
  businessProfile: unknown;
}

const viewOf = (row: Row) => ({
  delayHours: row.reviewRequestDelayHours,
  /** The link the message carries comes from the business profile; without it nothing is sent. */
  reviewLink: parseBusinessProfile(row.businessProfile).reviewLink ?? null,
  defaultDelayHours: REVIEW_DEFAULT_DELAY_HOURS,
});

async function viewIn(tx: Tx, tenantId: string) {
  const row = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: SELECT });
  return { ...viewOf(row), feature: await featureStateIn(tx, tenantId, Feature.reviewRequest) };
}

export function registerReviewRequestRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
  // Its sibling card in Mensagens automáticas (H-104).
  registerReturnAlertRoutes(app);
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
      data: { reviewRequestDelayHours: body.delayHours },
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
