import { PlanId, subscriptionCents, type BillingProvider } from '@app/core';
import type { Tx } from '@app/db';

// H-60: the Asaas subscription follows the Clínica team. Adding or removing a professional beyond
// the two included changes the value from the next invoice (no proration, like a plan change).

/** The provider refused the new value; the caller's transaction rolls back. */
export class TeamPriceFailure extends Error {
  readonly reason: unknown;
  constructor(reason: unknown) {
    super('subscription value not updated');
    this.reason = reason;
  }
}

/**
 * Inside the transaction that changed the team, after the change: `before` is the count before
 * it. No-op without a provider, without a subscription or when the value stays the same.
 */
export async function repriceTeam(
  tx: Tx,
  {
    provider,
    tenantId,
    before,
  }: { provider: BillingProvider | undefined; tenantId: string; before: number },
): Promise<void> {
  if (!provider) return;
  const { plan, billingSubscriptionId } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { plan: true, billingSubscriptionId: true },
  });
  const after = subscriptionCents(PlanId[plan], await tx.professional.count());
  if (!billingSubscriptionId || after === subscriptionCents(PlanId[plan], before)) return;
  try {
    await provider.updateSubscriptionValue(billingSubscriptionId, after);
  } catch (error) {
    throw new TeamPriceFailure(error);
  }
}
