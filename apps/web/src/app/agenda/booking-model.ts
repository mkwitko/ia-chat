import type { Slot } from './agenda-api';
import { addDaysIso } from './agenda-dates';
import { minuteOf } from './week-grid-model';

// Pure rules of the booking form: which days the strip shows, which one opens, how slots group.

export const STRIP_DAYS = 14;
const MINUTES_PER_HOUR = 60;
const AFTERNOON_HOUR = 12;
const EVENING_HOUR = 18;

export const Period = { morning: 'morning', afternoon: 'afternoon', evening: 'evening' } as const;
export type Period = (typeof Period)[keyof typeof Period];

/** Free slots per day; `undefined` while that day is still loading. */
export type DayCounts = ReadonlyMap<string, number | undefined>;

/** The next 14 days from today; a clicked day further ahead starts the strip instead. */
export function stripDays(today: string, clicked: string): string[] {
  const last = addDaysIso(today, STRIP_DAYS - 1);
  const start = clicked > last ? clicked : today;
  return Array.from({ length: STRIP_DAYS }, (_, index) => addDaysIso(start, index));
}

const hasSlots = (counts: DayCounts, day: string) => (counts.get(day) ?? 0) > 0;

/**
 * The day the form opens on: the clicked one if it has slots, else the first with slots.
 * Undefined while an earlier day is still loading (so the choice never jumps), or when none has any.
 */
export function firstDayWithSlots(
  days: readonly string[],
  counts: DayCounts,
  preferred: string,
): string | undefined {
  if (hasSlots(counts, preferred)) return preferred;
  for (const day of days) {
    const count = counts.get(day);
    if (count === undefined) return undefined;
    if (count > 0) return day;
  }
  return undefined;
}

/** The first day after `day` that has free slots, for the empty day's button. */
export function nextDayWithSlots(
  days: readonly string[],
  counts: DayCounts,
  day: string,
): string | undefined {
  return days.find((one) => one > day && hasSlots(counts, one));
}

function periodOf(minute: number): Period {
  if (minute < AFTERNOON_HOUR * MINUTES_PER_HOUR) return Period.morning;
  if (minute < EVENING_HOUR * MINUTES_PER_HOUR) return Period.afternoon;
  return Period.evening;
}

/** Slots in Manhã / Tarde / Noite (tenant zone), in order, skipping empty periods. */
export interface PeriodGroup {
  period: Period;
  slots: Slot[];
}

export function groupByPeriod(slots: readonly Slot[], timezone: string): PeriodGroup[] {
  const groups = Object.values(Period).map((period): PeriodGroup => ({ period, slots: [] }));
  for (const slot of slots) {
    const period = periodOf(minuteOf(slot.startsAt, timezone));
    groups.find((group) => group.period === period)?.slots.push(slot);
  }
  return groups.filter((group) => group.slots.length > 0);
}
