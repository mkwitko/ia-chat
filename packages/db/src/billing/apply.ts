import { fromDateKey, PaymentState, type ProviderPayment } from '@app/core';
import { Autonomy, ReferralState, SetupFee, TenantStatus } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';

type Client = Db['client'];

interface TenantState {
  id: string;
  status: TenantStatus;
  autonomy: Autonomy;
  trialEndedAt: Date | null;
  billingOverdueSince: Date | null;
  billingPaidDueDate: Date | null;
  setupFee: SetupFee;
  setupFeePaymentId: string | null;
  firstMonthPaymentId: string | null;
  referralState: ReferralState | null;
}

/** Not paying yet (invited consultório before its first payment, or in the free days). */
const BEFORE_PAYING: ReadonlySet<TenantStatus> = new Set([TenantStatus.setup, TenantStatus.trial]);
const REOPENS: ReadonlySet<TenantStatus> = new Set([...BEFORE_PAYING, TenantStatus.restricted]);
/** H-76: a referred business that has not paid its first month yet. */
const REFERRAL_OPEN: ReadonlySet<ReferralState> = new Set([
  ReferralState.signed_up,
  ReferralState.activated,
]);
const maxDate = (a: Date | null, b: Date): Date => (a && a > b ? a : b);

const TENANT_STATE = {
  id: true,
  status: true,
  autonomy: true,
  trialEndedAt: true,
  billingOverdueSince: true,
  billingPaidDueDate: true,
  setupFee: true,
  setupFeePaymentId: true,
  firstMonthPaymentId: true,
  referralState: true,
} as const;

/** A subscription invoice, or a one-off charge: the setup fee's first installment or the first month. */
const tenantOf = (client: Client, payment: ProviderPayment) =>
  client.tenant.findFirst({
    where: payment.subscriptionId
      ? { billingSubscriptionId: payment.subscriptionId }
      : { OR: [{ setupFeePaymentId: payment.id }, { firstMonthPaymentId: payment.id }] },
    select: TENANT_STATE,
  });

/**
 * Moves the tenant along with one subscription invoice or one of its first charges (E-25). Webhook
 * and reconciliation both call it, so it must be safe to repeat and to receive out of order.
 * Returns true when the tenant was found and the payment mattered. Other one-off charges (the
 * overage, the fee's second installment) match no tenant here.
 */
export async function applyPayment(client: Client, payment: ProviderPayment): Promise<boolean> {
  if (payment.state === PaymentState.other) return false;
  const tenant = await tenantOf(client, payment);
  if (!tenant) return false;
  const due = fromDateKey(payment.dueDate);
  if (payment.state !== PaymentState.paid) return applyOpen(client, tenant, { payment, due });
  if (payment.id === tenant.setupFeePaymentId) return applyFeePaid(client, tenant, due);
  return applyPaid(client, tenant, { due, firstMonth: payment.id === tenant.firstMonthPaymentId });
}

const clearsOverdue = (tenant: TenantState, due: Date) =>
  !tenant.billingOverdueSince || due <= tenant.billingOverdueSince;

/** Back on; the end of the trial had switched the assistant off, so it returns asking first. */
const turnedOn = (tenant: TenantState) => ({
  status: TenantStatus.active,
  ...(tenant.trialEndedAt !== null && tenant.autonomy === Autonomy.off
    ? { autonomy: Autonomy.approve }
    : {}),
});

/**
 * The setup fee's first installment (owner, 03/12/2026): settles the fee, which frees the
 * activation; the first month turns the assistant on, unless it was paid before. H-76: "ativou".
 */
async function applyFeePaid(client: Client, tenant: TenantState, due: Date): Promise<boolean> {
  // H-266: after the free days the fee and the month are charged together; the month came first.
  const monthPaid = tenant.billingPaidDueDate !== null && tenant.firstMonthPaymentId === null;
  const backOn = monthPaid && REOPENS.has(tenant.status) && clearsOverdue(tenant, due);
  const activated = tenant.referralState === ReferralState.signed_up;
  await client.tenant.update({
    where: { id: tenant.id },
    data: {
      setupFee: SetupFee.paid,
      // The provider may repeat the event: the first confirmation is the date that stays.
      ...(tenant.setupFee === SetupFee.due ? { setupFeePaidAt: new Date() } : {}),
      billingInvoiceUrl: null,
      ...(clearsOverdue(tenant, due) ? { billingOverdueSince: null, billingNoticeStep: 0 } : {}),
      ...(backOn ? turnedOn(tenant) : {}),
      ...(activated ? { referralState: ReferralState.activated } : {}),
    },
  });
  return true;
}

/**
 * A paid month reopens a setup, trial or restricted tenant, unless an older invoice is still open,
 * the setup fee is unpaid or the first month is still open (a later month paid ahead does not turn
 * the assistant on).
 */
async function applyPaid(
  client: Client,
  tenant: TenantState,
  { due, firstMonth }: { due: Date; firstMonth: boolean },
): Promise<boolean> {
  const clears = clearsOverdue(tenant, due);
  const monthSettled = firstMonth || tenant.firstMonthPaymentId === null;
  const feeSettled = tenant.setupFee !== SetupFee.due;
  const backOn = REOPENS.has(tenant.status) && clears && feeSettled && monthSettled;
  // H-76: a referred business's first month paid makes it "assinou"; the referrer's credit follows.
  const subscribed =
    firstMonth && tenant.referralState !== null && REFERRAL_OPEN.has(tenant.referralState);
  await client.tenant.update({
    where: { id: tenant.id },
    data: {
      billingPaidDueDate: maxDate(tenant.billingPaidDueDate, due),
      billingInvoiceUrl: null,
      ...(firstMonth ? { firstMonthPaymentId: null } : {}),
      ...(clears ? { billingOverdueSince: null, billingNoticeStep: 0 } : {}),
      ...(backOn ? turnedOn(tenant) : {}),
      ...(subscribed ? { referralState: ReferralState.subscribed } : {}),
    },
  });
  return true;
}

/** A pending or overdue invoice: keeps the pay link and the oldest overdue date. */
async function applyOpen(
  client: Client,
  tenant: TenantState,
  { payment, due }: { payment: ProviderPayment; due: Date },
): Promise<boolean> {
  const feeDone = payment.id === tenant.setupFeePaymentId && tenant.setupFee !== SetupFee.due;
  const alreadyPaid = tenant.billingPaidDueDate !== null && due <= tenant.billingPaidDueDate;
  if (feeDone || alreadyPaid) return false;
  const since = tenant.billingOverdueSince;
  const older = payment.state === PaymentState.overdue && (!since || due < since);
  await client.tenant.update({
    where: { id: tenant.id },
    data: {
      billingInvoiceUrl: payment.invoiceUrl,
      ...(older ? { billingOverdueSince: due } : {}),
    },
  });
  return true;
}

const nextMonth = (date: Date): Date => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

/**
 * The subscription is gone at the provider (we cancelled it, or support did). The assistant keeps
 * working until the end of the month already paid, or of the trial (the trial sweep ends that);
 * the daily billing job stops it at `billing_ends_at`. Nothing paid ahead: it stops now.
 */
export async function markSubscriptionCancelled(
  client: Client,
  subscriptionId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const tenant = await client.tenant.findUnique({
    where: { billingSubscriptionId: subscriptionId },
    select: { id: true, status: true, billingPaidDueDate: true },
  });
  if (!tenant) return false;
  const paidUntil = tenant.billingPaidDueDate ? nextMonth(tenant.billingPaidDueDate) : null;
  const endsAt = paidUntil && paidUntil > now ? paidUntil : null;
  const keepsOn = endsAt !== null || BEFORE_PAYING.has(tenant.status);
  await client.tenant.update({
    where: { id: tenant.id },
    data: {
      billingSubscriptionId: null,
      billingOverdueSince: null,
      billingNoticeStep: 0,
      billingInvoiceUrl: null,
      billingEndsAt: endsAt,
      ...(keepsOn ? {} : { status: TenantStatus.cancelled }),
    },
  });
  return true;
}
