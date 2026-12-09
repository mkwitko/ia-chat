import { subscriptionCents, type PlanId } from './plans.ts';

export interface FeeInput {
  plan: PlanId;
  professionals: number;
  /** An Asaas subscription exists; courtesy accounts and accounts still in setup have none. */
  subscribed: boolean;
}

/**
 * VEN-02: the monthly fee to set next to the recovered money, from plans.ts. Null when the
 * account pays nothing, so there is no comparison to show.
 */
export function monthlyFeeCents({ plan, professionals, subscribed }: FeeInput): number | null {
  return subscribed ? subscriptionCents(plan, professionals) : null;
}
