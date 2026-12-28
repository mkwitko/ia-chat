import { ChangeKind, MAX_CHANGES, MAX_CLIENTS, tipKeySchema } from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed } from '../setup/guarded.ts';
import { CHAT_ENTITY, Outcome } from './signals.ts';

// H-285: what the owner turned down, so the next suggestions fit better: a card discarded (its
// kinds only) and a suggestion closed.

export const DISCARD_PATH = '/api/config-by-text/discard';
export const DISMISS_PATH = '/api/config-by-text/tips/dismiss';

const discardSchema = z
  .object({
    kinds: z
      .array(z.enum(ChangeKind))
      .min(1)
      .max(MAX_CHANGES + MAX_CLIENTS),
  })
  .strict();
const dismissSchema = z.object({ key: tipKeySchema }).strict();

type Noted = { outcome: keyof typeof Outcome; kinds: string[] } | { dismissedTip: string };

export const note = (tenant: TenantContext, after: Noted) =>
  tenant.withTenant((tx) =>
    audit(tx, tenant, {
      entity: CHAT_ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.decline,
      after,
    }),
  );

export function registerFeedbackRoutes(app: FastifyInstance): void {
  const owner = { preHandler: requireTenant(Permission.featuresManage) };
  app.post(DISCARD_PATH, owner, discard);
  app.post(DISMISS_PATH, owner, dismiss);
}

async function discard(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, discardSchema);
  if (!input) return reply;
  await note(input.tenant, { outcome: Outcome.discarded, kinds: input.body.kinds });
  return { ok: true };
}

async function dismiss(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, dismissSchema);
  if (!input) return reply;
  await note(input.tenant, { dismissedTip: input.body.key });
  return { ok: true };
}
