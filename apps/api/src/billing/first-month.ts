import {
  afterDiscountCents,
  dateKey,
  MS_PER_DAY,
  previousMonth,
  subscriptionCents,
  type BillingProvider,
} from '@app/core';
import { TenantStatus, type Tx } from '@app/db';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { plusMonth } from './fee-charges.ts';
import { ENTITY, type Contract, type TenantRow } from './contract.ts';

const DESCRIPTION = 'Assinatura Consultório Aberto';
const FIRST_MONTH_DESCRIPTION = 'Primeiro mês — Consultório Aberto';
const FIRST_MONTH_REFERENCE = 'first-month';
const referralNote = (percent: number) => ` (${String(percent)}% de desconto de indicação)`;

/** Tomorrow, or after the free days (H-266) or a period already paid before a cancellation. */
export const firstMonthDue = (
  row: Pick<TenantRow, 'trialEndsAt' | 'billingEndsAt'>,
  tomorrow: Date,
): Date => {
  const dates = [row.trialEndsAt, row.billingEndsAt].filter((date) => date !== null);
  return new Date(Math.max(tomorrow.getTime(), ...dates.map((date) => date.getTime())));
};

/**
 * Moment 2 (owner, 03/12/2026), on activation: the first month as a one-off charge and the
 * subscription, whose first invoice falls a month later. H-74: the referral discount comes off
 * this first month only. Never a month charge without its subscription.
 */
async function createRemote(provider: BillingProvider, row: TenantRow, input: Contract) {
  const customerId =
    row.billingCustomerId ??
    (await provider.createCustomer({ tenantId: row.id, ...input.customer })).id;
  const due = firstMonthDue(row, new Date(input.now.getTime() + MS_PER_DAY));
  const full = subscriptionCents(input.plan, input.professionals);
  const { referralPercent: percent } = input;
  const charge = await provider.createCharge({
    customerId,
    cents: afterDiscountCents(full, percent),
    dueDate: dateKey(due),
    description: FIRST_MONTH_DESCRIPTION + (percent > 0 ? referralNote(percent) : ''),
    reference: `${FIRST_MONTH_REFERENCE}:${row.id}`,
  });
  const subscription = await provider
    .createSubscription({
      customerId,
      cents: full,
      firstDueDate: dateKey(plusMonth(due)),
      description: DESCRIPTION,
      tenantId: row.id,
    })
    .catch(async (error: unknown) => {
      // Nobody may pay a first month that belongs to no subscription.
      await provider.cancelCharge(charge.id);
      throw error;
    });
  return { customerId, subscriptionId: subscription.id, charge };
}

/** Charges the first month and saves it; the tenant waits for that payment (webhook) to turn on. */
export async function startFirstMonth(
  provider: BillingProvider,
  { tenant, row, input }: { tenant: TenantContext; row: TenantRow; input: Contract },
): Promise<void> {
  const remote = await createRemote(provider, row, input);
  await tenant
    .withTenant((tx) => save(tx, tenant, { row, input, remote }))
    .catch(async (error: unknown) => {
      // Not saved here, the subscription would send invoices for ever and match no client.
      await provider.cancelSubscription(remote.subscriptionId);
      await provider.cancelCharge(remote.charge.id);
      throw error;
    });
}

interface Saved {
  row: TenantRow;
  input: Contract;
  remote: Awaited<ReturnType<typeof createRemote>>;
}

async function save(tx: Tx, tenant: TenantContext, { row, input, remote }: Saved) {
  const { plan, referralPercent } = input;
  await tx.tenant.update({
    where: { id: row.id },
    data: {
      plan,
      billingCustomerId: remote.customerId,
      billingSubscriptionId: remote.subscriptionId,
      billingInvoiceUrl: remote.charge.invoiceUrl,
      firstMonthPaymentId: remote.charge.id,
      billingOverdueSince: null,
      billingNoticeStep: 0,
      billingEndsAt: null,
      // Usage before subscribing is not billed as overage: counting starts with the current month.
      billingOverageThrough: previousMonth(input.now),
      ...(referralPercent > 0 ? { referralPercent } : {}),
      // A cancelled tenant waits for its first payment in restricted mode.
      ...(row.status === TenantStatus.cancelled ? { status: TenantStatus.restricted } : {}),
    },
  });
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: row.id,
    action: AuditAction.create,
    after: { plan, firstMonthCents: remote.charge.cents },
  });
}
