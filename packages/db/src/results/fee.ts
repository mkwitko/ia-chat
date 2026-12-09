import { monthlyFeeCents, PlanId } from '@app/core';
import type { Tx } from '../index.ts';

/** VEN-02: the tenant's monthly fee (plans.ts), or null for a courtesy account without subscription. */
export async function tenantFeeCents(tx: Tx, tenantId: string): Promise<number | null> {
  const { plan, billingSubscriptionId } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { plan: true, billingSubscriptionId: true },
  });
  return monthlyFeeCents({
    plan: PlanId[plan],
    professionals: await tx.professional.count(),
    subscribed: billingSubscriptionId !== null,
  });
}
