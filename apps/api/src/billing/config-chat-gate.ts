import { Task } from '@app/ai';
import { SetupFee, TenantStatus, type Tx } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PermissionRequest } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { SIMULATOR_USAGE_PREFIX } from '../simulator/simulator-routes.ts';
import { aiAllowed } from './ai-gate.ts';

/**
 * H-277, H-279 (owner, 28/12/2026): the settings chat comes with the 7 free days (H-266) and also
 * answers before them, while the account is set up; a trial ended without a plan closes it. It has
 * 200 messages: a month for who bought, in total for who did not yet. Audios count apart, by the
 * same number, so a spoken message is one message.
 */
export const CHAT_MESSAGES = 200;
/** The panel's gateway tags its usage rows (index.ts): the bare task name counts nothing. */
export const usageTask = (task: ChatTask): string => `${SIMULATOR_USAGE_PREFIX}:${task}`;
export type ChatTask = typeof Task.configText | typeof Task.transcribe;

const SELECT = { setupFee: true, setupFeePaidAt: true, status: true, trialEndsAt: true } as const;

/** The month's first day, in UTC like the AI budget; or the purchase, when it came later. */
function countedFrom(paidAt: Date | null, now: Date): Date {
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return paidAt && paidAt > month ? paidAt : month;
}

/** Why the chat does not answer now, or null. */
async function refusal(tx: Tx, tenantId: string, task: ChatTask) {
  const row = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: SELECT });
  const settingUp = row.status === TenantStatus.setup && row.trialEndsAt === null;
  if (!aiAllowed(row) && !settingUp)
    return { status: HttpStatus.paymentRequired, error: ErrorCode.setupFeeUnpaid };
  const bought = row.setupFee !== SetupFee.due || row.status === TenantStatus.active;
  const since = bought ? { createdAt: { gte: countedFrom(row.setupFeePaidAt, new Date()) } } : {};
  const counted = { conversationId: null, task: usageTask(task), ...since };
  const used = await tx.aiUsage.count({ where: counted });
  if (used < CHAT_MESSAGES) return null;
  const error = bought ? ErrorCode.chatMonthLimit : ErrorCode.chatTotalLimit;
  return { status: HttpStatus.tooManyRequests, error };
}

/** preHandler chain of the settings chat: tenant guard, then its own gate. */
export const requireConfigChat = (permission: PermissionRequest, task: ChatTask) => [
  requireTenant(permission),
  async (request: FastifyRequest, reply: FastifyReply) => {
    const { tenant } = request;
    if (!tenant) return;
    const refused = await tenant.withTenant((tx) => refusal(tx, tenant.tenantId, task));
    if (refused) return reply.code(refused.status).send({ error: refused.error });
  },
];
