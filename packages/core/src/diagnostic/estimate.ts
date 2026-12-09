import { PLANS, type PlanId } from '../plans.ts';

/** "1 em 3": the visitor's guess of how many unanswered requests would have become a session. */
export const DEFAULT_CONVERSION_ONE_IN = 3;

export interface EstimateInput {
  sessionCents: number;
  unansweredPerMonth: number;
  conversionOneIn: number;
}

/** Monthly revenue at risk, in integer cents; 0 while the price or the assumption is missing. */
export function estimateMonthlyCents(input: EstimateInput): number {
  const { sessionCents, unansweredPerMonth, conversionOneIn } = input;
  if (sessionCents <= 0 || unansweredPerMonth <= 0 || conversionOneIn <= 0) return 0;
  return Math.round((sessionCents * unansweredPerMonth) / conversionOneIn);
}

/** How many sessions pay the plan's monthly price ("1 sessão paga o Essencial"). */
export function sessionsToPayPlan(plan: PlanId, sessionCents: number): number {
  return sessionCents <= 0 ? 0 : Math.ceil(PLANS[plan].monthlyCents / sessionCents);
}
