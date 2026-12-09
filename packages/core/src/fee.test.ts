import { describe, expect, it } from 'vitest';
import { monthlyFeeCents } from './fee.ts';
import { PLANS, PlanId, subscriptionCents } from './plans.ts';

// VEN-02: the monthly fee shown next to the recovered money comes from plans.ts only; accounts
// without a subscription (courtesy, setup) have no fee to compare.

describe('monthlyFeeCents', () => {
  it('is the plan price, from plans.ts', () => {
    const fee = monthlyFeeCents({ plan: PlanId.essencial, professionals: 1, subscribed: true });
    expect(fee).toBe(PLANS.essencial.monthlyCents);
  });

  it('adds the Clínica extra professionals', () => {
    const input = { plan: PlanId.clinica, professionals: 3, subscribed: true };
    expect(monthlyFeeCents(input)).toBe(subscriptionCents(PlanId.clinica, 3));
  });

  it('is null without a subscription (courtesy account)', () => {
    const input = { plan: PlanId.pro, professionals: 1, subscribed: false };
    expect(monthlyFeeCents(input)).toBeNull();
  });
});
