import { monthOf, PlanId, trialCapReached, usageStatus } from '@app/core';
import { MessageAuthor, TenantStatus, type Tx } from '@app/db';
import { DeliveryMode, type TurnReply } from './turn-types.ts';

/** Spec 01: past the owner's overage cap the assistant only tells the patient to wait. */
export const RESTRICTED_MESSAGE =
  'Recebi a sua mensagem. O profissional vai te responder em breve.';

/** The assistant is off for these; the waiting message is not sent before the first payment (H-217). */
const OFF: ReadonlySet<TenantStatus> = new Set([TenantStatus.restricted, TenantStatus.cancelled]);

/** H-217: the waiting message goes out at most once per conversation in this window. */
const WAITING_WINDOW_MS = 86_400_000;

/** none: model runs. silent: before the first payment, nothing is sent. waiting: fixed message. */
export const Restriction = { none: 'none', silent: 'silent', waiting: 'waiting' } as const;
export type Restriction = (typeof Restriction)[keyof typeof Restriction];

/**
 * True when no model call may be made (E-18): the tenant is not paying (no setup fee and first
 * month yet, overdue, cancelled), this month's overage passed the owner's cap, or a legacy trial
 * reached its conversation cap (RF-81).
 */
export async function isRestricted(tx: Tx, tenantId: string): Promise<boolean> {
  return (await restrictionOf(tx, tenantId)) !== Restriction.none;
}

export async function restrictionOf(tx: Tx, tenantId: string): Promise<Restriction> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { plan: true, overageCapCents: true, status: true },
  });
  if (tenant.status === TenantStatus.setup) return Restriction.silent;
  if (OFF.has(tenant.status)) return Restriction.waiting;
  const counter = await tx.usageCounter.findUnique({
    where: { tenantId_month: { tenantId, month: monthOf(new Date()) } },
  });
  const conversations = counter?.conversations ?? 0;
  if (trialCapReached({ status: tenant.status, conversations })) return Restriction.waiting;
  if (tenant.overageCapCents === null) return Restriction.none;
  const capped = usageStatus({
    plan: PlanId[tenant.plan],
    conversations,
    capCents: tenant.overageCapCents,
    professionals: await tx.professional.count(),
  }).restricted;
  return capped ? Restriction.waiting : Restriction.none;
}

/** H-217: true when the waiting message already went to this conversation in the last 24 h. */
export async function waitingAlreadySent(tx: Tx, conversationId: string): Promise<boolean> {
  const sent = await tx.message.findFirst({
    where: {
      conversationId,
      author: MessageAuthor.ai,
      text: RESTRICTED_MESSAGE,
      createdAt: { gte: new Date(Date.now() - WAITING_WINDOW_MS) },
    },
    select: { id: true },
  });
  return sent !== null;
}

/** No model call; the patient is told to wait. Control never changes (H-217). */
export const restrictedReply = (): TurnReply => ({
  text: RESTRICTED_MESSAGE,
  model: 'none',
  costMicroUsd: 0n,
  mode: DeliveryMode.send,
  handoff: false,
});
