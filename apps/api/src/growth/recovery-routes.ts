import {
  Feature,
  RECOVERY_DEFAULT_TEXTS,
  RECOVERY_MAX_TEXT,
  RECOVERY_REASONS,
  RecoveryReason,
  hasTimeOrPrice,
  parseRecoveryTexts,
} from '@app/core';
import { featureStateIn, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// JOR-05 (H-130): one approved text per reason the client stopped. Saving a text is approving it
// (like H-44); clearing it stops that reason. A time or a price is refused: they go stale, and
// the assistant offers them in its reply. On/off is the feature lead_follow_up (H-56).

const PATH = '/api/growth/recovery';
const ENTITY = 'recovery_text';
/** The text carries a time or a price (H-130). */
export const TIME_OR_PRICE = 'time_or_price_in_text';

const bodySchema = z
  .object({
    reason: z.enum(RecoveryReason),
    /** The text the owner read and approved; null clears it. */
    text: z.string().trim().min(1).max(RECOVERY_MAX_TEXT).nullable(),
  })
  .strict();

async function viewIn(tx: Tx, tenantId: string) {
  const row = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { recoveryTexts: true },
  });
  const texts = parseRecoveryTexts(row.recoveryTexts);
  return {
    feature: await featureStateIn(tx, tenantId, Feature.leadFollowUp),
    reasons: RECOVERY_REASONS.map((reason) => ({
      reason,
      /** Null until the owner approves one; nothing goes out for this reason without it. */
      text: texts[reason] ?? null,
      defaultText: RECOVERY_DEFAULT_TEXTS[reason],
    })),
  };
}

export function registerRecoveryRoutes(app: FastifyInstance): void {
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
  if (body.text && hasTimeOrPrice(body.text))
    return reply.code(HttpStatus.badRequest).send({ error: TIME_OR_PRICE });
  return tenant.withTenant(async (tx) => {
    const row = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { recoveryTexts: true },
    });
    const before = parseRecoveryTexts(row.recoveryTexts);
    const after = Object.fromEntries(
      RECOVERY_REASONS.flatMap((reason) => {
        const text = reason === body.reason ? body.text : before[reason];
        return text ? [[reason, text]] : [];
      }),
    );
    await tx.tenant.update({ where: { id: tenant.tenantId }, data: { recoveryTexts: after } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: { reason: body.reason, text: before[body.reason] ?? null },
      after: body,
    });
    return viewIn(tx, tenant.tenantId);
  });
}
