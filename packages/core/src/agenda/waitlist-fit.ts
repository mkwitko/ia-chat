import { periodOf, type DayPeriod } from './spread.ts';
import { localParts, weekdayOf } from './zoned.ts';

// JOR-05 (H-131): the periods and weekdays a waitlist entry accepts. Empty means any.

export interface WaitlistFilter {
  periods: readonly DayPeriod[];
  /** 0 = Sunday. */
  weekdays: readonly number[];
}

export function fitsWaitlist(filter: WaitlistFilter, start: Date, timezone: string): boolean {
  const parts = localParts(start, timezone);
  const periodOk =
    filter.periods.length === 0 || filter.periods.includes(periodOf(parts.minuteOfDay));
  const dayOk = filter.weekdays.length === 0 || filter.weekdays.includes(weekdayOf(parts));
  return periodOk && dayOk;
}
