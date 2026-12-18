import { weekdayOf, type LocalDate } from './zoned.ts';

// Spec 05, "Dias sob consulta e horários por data": a day the professional arranges case by case,
// and a date whose hours differ from the weekly ones.

/** Hours of one date; they replace the weekly windows of that date. */
export interface DayOverride {
  date: LocalDate;
  windows: readonly { startMinute: number; endMinute: number }[];
}

/** Days with no automatic slots: the assistant says the professional arranges them. */
export interface OnRequest {
  /** Every such weekday (0 = Sunday). */
  weekdays: readonly number[];
  /** Single dates. */
  dates: readonly LocalDate[];
}

const sameDate = (a: LocalDate, b: LocalDate) =>
  a.year === b.year && a.month === b.month && a.day === b.day;

export function isOnRequest(onRequest: OnRequest | undefined, day: LocalDate): boolean {
  if (!onRequest) return false;
  return (
    onRequest.weekdays.includes(weekdayOf(day)) || onRequest.dates.some((d) => sameDate(d, day))
  );
}

export function overrideFor(
  overrides: readonly DayOverride[] | undefined,
  day: LocalDate,
): DayOverride | undefined {
  return overrides?.find((one) => sameDate(one.date, day));
}
