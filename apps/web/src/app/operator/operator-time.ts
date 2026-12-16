// Pure time helpers of the operator area (H-168, H-169). The web does not import server code, so the
// 7-day warning mirrors PLAN_END_WARNING_DAYS of packages/core/src/plan-term.ts.

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const PLAN_END_WARNING_DAYS = 7;
const MS_PER_DAY = 86_400_000;

export interface Countdown {
  hours: number;
  minutes: number;
}

/** Time left until `endsAt`, rounded up to the minute; null when it already passed. */
export function countdown(endsAt: string, now: Date): Countdown | null {
  const left = new Date(endsAt).getTime() - now.getTime();
  if (left <= 0) return null;
  const totalMinutes = Math.ceil(left / MS_PER_MINUTE);
  return {
    hours: Math.floor(totalMinutes / MINUTES_PER_HOUR),
    minutes: totalMinutes % MINUTES_PER_HOUR,
  };
}

/** Whole days until the plan ends (rounded up), or null when there is no end date or it passed. */
export function planDaysLeft(endsAt: string | null, now: Date): number | null {
  if (!endsAt) return null;
  const left = new Date(endsAt).getTime() - now.getTime();
  return left > 0 ? Math.ceil(left / MS_PER_DAY) : null;
}

/** The preview of a plan end date: same day `months` later, clamped to the month's last day. */
export function addMonths(from: Date, months: number): Date {
  const end = new Date(from.getTime());
  end.setDate(1);
  end.setMonth(end.getMonth() + months);
  const last = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
  end.setDate(Math.min(from.getDate(), last));
  return end;
}

/** The preview of a free-days end date. */
export function addDays(from: Date, days: number): Date {
  const end = new Date(from.getTime());
  end.setDate(end.getDate() + days);
  return end;
}

/** True in the 7 days before the plan ends. */
export function planEndsSoon(endsAt: string | null, now: Date): boolean {
  const days = planDaysLeft(endsAt, now);
  return days !== null && days <= PLAN_END_WARNING_DAYS;
}
