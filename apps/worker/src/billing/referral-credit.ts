import {
  discountCents,
  fromDateKey,
  nextCreditPayment,
  PaymentState,
  type ProviderPayment,
} from '@app/core';
import { ReferralState } from '@app/db';
import type { BillingDeps } from './types.ts';

// H-74: the referrer's side of the referral reward. Each referred business whose first payment was
// confirmed ("assinou") is worth one credit: the referred plan's percentage off ONE of the
// referrer's monthly invoices. One credit per invoice, so credits never stack on a month; the
// others wait for the next invoices. The discount lowers the invoice's value at Asaas.

const CREDIT = {
  id: true,
  referredTenantId: true,
  paymentId: true,
  percent: true,
  fullCents: true,
  discountCents: true,
} as const;

interface Credit {
  id: string;
  referredTenantId: string;
  paymentId: string;
  percent: number;
  fullCents: number;
  discountCents: number;
}

/**
 * Only an invoice still pending is changed (never one received, confirmed or overdue). Asaas has
 * answered HTTP 500 to this PUT in the sandbox: a refusal leaves no credit, and tomorrow retries.
 */
const OPEN: ReadonlySet<PaymentState> = new Set([PaymentState.pending]);

export interface Referrer {
  id: string;
  billingSubscriptionId: string | null;
}

/**
 * Once a day per subscribed business: keeps the credits already given on their invoices, then
 * grants at most one new one. Returns true when a new credit went on an invoice.
 */
export async function applyReferralCredits(deps: BillingDeps, referrer: Referrer) {
  const subscriptionId = referrer.billingSubscriptionId;
  if (!subscriptionId) return false;
  const credits = await deps.db.withTenant(referrer.id, (tx) =>
    tx.referralCredit.findMany({ select: CREDIT }),
  );
  const earned = await nextEarned(deps, referrer.id, credits);
  if (!earned && credits.length === 0) return false;
  const payments = await deps.provider.listPayments(subscriptionId);
  await keepCredits(deps, { referrerId: referrer.id, credits, payments });
  if (!earned?.referralPercent) return false;
  const payment = nextCreditPayment(payments, new Set(credits.map((c) => c.paymentId)));
  if (!payment) return false;
  return grant(deps, {
    referrerId: referrer.id,
    referredId: earned.id,
    percent: earned.referralPercent,
    payment,
  });
}

/** The oldest referred business that paid and has no credit yet. */
const nextEarned = (deps: BillingDeps, referrerId: string, credits: readonly Credit[]) =>
  deps.db.client.tenant.findFirst({
    where: {
      referredByTenantId: referrerId,
      referralState: ReferralState.subscribed,
      id: { notIn: credits.map((c) => c.referredTenantId) },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, referralPercent: true },
  });

interface Grant {
  referrerId: string;
  referredId: string;
  percent: number;
  payment: ProviderPayment;
}

/**
 * Records the credit first (the unique indexes refuse a second one for the same referred business
 * or invoice), then lowers the invoice. If the provider refuses, the record goes and tomorrow retries.
 */
async function grant(deps: BillingDeps, { referrerId, referredId, percent, payment }: Grant) {
  const discount = discountCents(payment.cents, percent);
  if (discount <= 0) return false;
  const credit = await deps.db.withTenant(referrerId, (tx) =>
    tx.referralCredit.create({
      data: {
        tenantId: referrerId,
        referredTenantId: referredId,
        percent,
        paymentId: payment.id,
        dueDate: fromDateKey(payment.dueDate),
        fullCents: payment.cents,
        discountCents: discount,
      },
    }),
  );
  try {
    const cents = payment.cents - discount;
    await deps.provider.updatePayment({ paymentId: payment.id, cents, dueDate: payment.dueDate });
  } catch (error) {
    await deps.db.withTenant(referrerId, (tx) =>
      tx.referralCredit.delete({ where: { id: credit.id } }),
    );
    throw error;
  }
  return true;
}

interface Kept {
  referrerId: string;
  credits: readonly Credit[];
  payments: readonly ProviderPayment[];
}

/**
 * A plan or team change rewrites open invoices at the full value (updatePendingPayments): the
 * discount goes back on, at the same percentage of the new value.
 */
async function keepCredits(deps: BillingDeps, { referrerId, credits, payments }: Kept) {
  for (const credit of credits) {
    const payment = payments.find((p) => p.id === credit.paymentId);
    if (!payment || !OPEN.has(payment.state)) continue;
    if (payment.cents === credit.fullCents - credit.discountCents) continue;
    const discount = discountCents(payment.cents, credit.percent);
    const cents = payment.cents - discount;
    await deps.provider.updatePayment({ paymentId: payment.id, cents, dueDate: payment.dueDate });
    await deps.db.withTenant(referrerId, (tx) =>
      tx.referralCredit.update({
        where: { id: credit.id },
        data: { fullCents: payment.cents, discountCents: discount },
      }),
    );
  }
}
