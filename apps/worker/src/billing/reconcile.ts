import { applyPayment, markSubscriptionCancelled, SetupFee, TenantStatus } from '@app/db';
import type { BillingDeps } from './types.ts';

/**
 * Tenants that hold a subscription or an open first charge (the setup fee's first installment, or
 * the first month), not cancelled; optionally just one.
 */
export function subscribedTenants(deps: BillingDeps) {
  return deps.db.client.tenant.findMany({
    where: {
      OR: [
        { billingSubscriptionId: { not: null } },
        { setupFee: SetupFee.due, setupFeePaymentId: { not: null } },
        { firstMonthPaymentId: { not: null } },
      ],
      status: { not: TenantStatus.cancelled },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: {
      id: true,
      plan: true,
      status: true,
      billingCustomerId: true,
      billingSubscriptionId: true,
      billingOverdueSince: true,
      billingNoticeStep: true,
      billingInvoiceUrl: true,
      billingOverageThrough: true,
      setupFee: true,
      setupFeePaymentId: true,
      firstMonthPaymentId: true,
    },
  });
}

/**
 * Spec 05: Asaas pauses a webhook queue after 15 failures in a row, so once a day we ask the
 * provider for every subscription's invoices and apply them, oldest first. Same function as the
 * webhook, so a missed event is only late, never lost.
 */
export async function reconcileTenant(deps: BillingDeps, subscriptionId: string): Promise<void> {
  const subscription = await deps.provider.getSubscription(subscriptionId);
  if (!subscription.active) {
    await markSubscriptionCancelled(deps.db.client, subscriptionId, deps.now);
    return;
  }
  const payments = await deps.provider.listPayments(subscriptionId);
  payments.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  for (const payment of payments) await applyPayment(deps.db.client, payment);
}

/** The open first charges (the fee's first installment, the first month) are asked apart. */
export async function reconcileFirstCharge(
  deps: BillingDeps,
  tenant: {
    setupFee: SetupFee;
    setupFeePaymentId: string | null;
    firstMonthPaymentId: string | null;
  },
): Promise<void> {
  const fee = tenant.setupFee === SetupFee.due ? tenant.setupFeePaymentId : null;
  for (const id of [fee, tenant.firstMonthPaymentId])
    if (id) await applyPayment(deps.db.client, await deps.provider.getPayment(id));
}

/** A cancelled subscription whose paid period is over: the assistant stops now. */
export async function endPaidPeriods(deps: BillingDeps): Promise<number> {
  const done = await deps.db.client.tenant.updateMany({
    where: {
      billingEndsAt: { lte: deps.now },
      status: { not: TenantStatus.cancelled },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    data: { status: TenantStatus.cancelled, billingEndsAt: null },
  });
  return done.count;
}
