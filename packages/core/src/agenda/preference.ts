import type { Interval } from './slots.ts';
import { DayPeriod, MAX_OPTIONS, periodOf, pickSpread } from './spread.ts';
import { localParts, weekdayOf } from './zoned.ts';

// H-80: the client's preferred period and weekdays rank the free slots the agenda found.
// The times still come from the agenda; a preference only decides which ones go first.

export { DayPeriod };

export interface SlotPreference {
  period?: DayPeriod | undefined;
  /** 0 = Sunday, like the availability rules. */
  weekdays: readonly number[];
}

export interface RankedSlot<T> {
  slot: T;
  preferred: boolean;
}

export const hasPreference = (pref: SlotPreference): boolean =>
  pref.period !== undefined || pref.weekdays.length > 0;

/** Every preference that is set must hold; with none set, nothing is preferred. */
export function matchesPreference(slot: Interval, pref: SlotPreference, timezone: string): boolean {
  if (!hasPreference(pref)) return false;
  const parts = localParts(slot.start, timezone);
  const periodOk = !pref.period || periodOf(parts.minuteOfDay) === pref.period;
  const dayOk = pref.weekdays.length === 0 || pref.weekdays.includes(weekdayOf(parts));
  return periodOk && dayOk;
}

/** The preferred slots spread first, the others fill what is left; in time order. */
export function pickPreferred<T extends Interval>(
  slots: readonly T[],
  pref: SlotPreference,
  { timezone, max = MAX_OPTIONS }: { timezone: string; max?: number },
): RankedSlot<T>[] {
  const preferred = slots.filter((slot) => matchesPreference(slot, pref, timezone));
  const others = slots.filter((slot) => !preferred.includes(slot));
  const first = pickSpread(preferred, { timezone, max });
  const rest = pickSpread(others, { timezone, max: max - first.length });
  return [
    ...first.map((slot) => ({ slot, preferred: true })),
    ...rest.map((slot) => ({ slot, preferred: false })),
  ].toSorted((a, b) => a.slot.start.getTime() - b.slot.start.getTime());
}
