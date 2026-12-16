import * as z from 'zod';

// H-169: a plan released by hand (courtesy) holds for a number of months; at the end date the
// account falls back to the state it has without a plan. The operator is warned 7 days before.

export const MAX_PLAN_MONTHS = 36;
export const PLAN_END_WARNING_DAYS = 7;
const MS_PER_DAY = 86_400_000;

export const planTermMonthsSchema = z.int().min(1).max(MAX_PLAN_MONTHS);

/** Free days (owner, 16/12/2026): a courtesy can also be granted in days. */
export const MAX_PLAN_DAYS = 365;
export const planTermDaysSchema = z.int().min(1).max(MAX_PLAN_DAYS);

/** Same time `days` later (UTC). */
export function addDaysUtc(from: Date, days: number): Date {
  return new Date(from.getTime() + days * MS_PER_DAY);
}

/** Same day and time `months` later (UTC); a day the month lacks becomes the month's last day. */
export function addMonthsUtc(from: Date, months: number): Date {
  const target = new Date(from.getTime());
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(from.getUTCDate(), lastDay));
  return target;
}

/** True from 7 days before the end until the end itself; null (no term) never warns. */
export function planEndingSoon(endsAt: Date | null, now: Date): boolean {
  if (!endsAt) return false;
  const left = endsAt.getTime() - now.getTime();
  return left > 0 && left <= PLAN_END_WARNING_DAYS * MS_PER_DAY;
}
