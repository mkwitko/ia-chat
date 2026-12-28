import { localParts, MS_PER_MINUTE } from './zoned.ts';
import type { Interval } from './slots.ts';

// H-274: the professional fills the day around the visits already booked: with one at 14h he offers
// 13h and 15h; with 13h and 17h, the times between them that touch one (14h and 16h).

export interface NearSlot extends Interval {
  /** That day's visits, the same array for every slot of the day; absent when the setting is off. */
  dayVisits?: readonly Interval[];
}

/** Slots follow a grid, so one beside a visit can start a little after it ends. */
const BESIDE_MINUTES = 30;
const NOON_MINUTE = 720;
const BESIDE_MS = BESIDE_MINUTES * MS_PER_MINUTE;

const gapTo = (slot: Interval, visit: Interval): number =>
  Math.max(slot.start.getTime() - visit.end.getTime(), visit.start.getTime() - slot.end.getTime());

const gapOf = (slot: Interval, visits: readonly Interval[]): number =>
  Math.min(...visits.map((visit) => gapTo(slot, visit)));

type IsMorning = (start: Date) => boolean;

/**
 * Two visits in one turn: the free times between them replace the others of that turn. A visit in
 * the morning and one in the afternoon do not make a pair (the lunch break sits between them).
 */
function fillTurns<T extends Interval>(
  slots: readonly T[],
  { visits, isMorning }: { visits: readonly Interval[]; isMorning: IsMorning },
): T[] {
  const sameTurn = (slot: Interval) =>
    visits.filter((visit) => isMorning(visit.start) === isMorning(slot.start));
  const between = slots.filter(
    (slot) =>
      sameTurn(slot).some((visit) => visit.end <= slot.start) &&
      sameTurn(slot).some((visit) => visit.start >= slot.end),
  );
  const filled = new Set(between.map((slot) => isMorning(slot.start)));
  return slots.filter((slot) => between.includes(slot) || !filled.has(isMorning(slot.start)));
}

/** One day's free slots (in order) that sit beside a visit. */
function besideInDay<T extends Interval>(
  slots: readonly T[],
  day: { visits: readonly Interval[]; isMorning: IsMorning },
): T[] {
  const { visits } = day;
  if (visits.length === 0) return [];
  const pool = fillTurns(slots, day);
  const beside = new Set(
    visits.flatMap((visit) => [
      pool.findLast((slot) => slot.end <= visit.start),
      pool.find((slot) => slot.start >= visit.end),
    ]),
  );
  const near = pool.filter((slot) => beside.has(slot));
  const limit = Math.max(BESIDE_MS, Math.min(...near.map((slot) => gapOf(slot, visits))));
  return near.filter((slot) => gapOf(slot, visits) <= limit);
}

/** The slots to offer first, day by day. */
export function besideVisits<T extends NearSlot>(slots: readonly T[], timezone: string): T[] {
  const isMorning = (start: Date) => localParts(start, timezone).minuteOfDay < NOON_MINUTE;
  const days = Map.groupBy(slots, (slot) => slot.dayVisits);
  return [...days].flatMap(([visits = [], ofDay]) => besideInDay(ofDay, { visits, isMorning }));
}
