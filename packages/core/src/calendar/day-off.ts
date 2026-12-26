import { words } from '../agenda/name-match.ts';
import type { Interval } from '../agenda/slots.ts';

// H-267: Google creates an all-day event as "free", so "Férias" blocked nothing and the assistant
// offered those days. Read by code from the title; the title goes nowhere.

const DAY_OFF_WORDS = new Set(['ferias', 'folga', 'viagem', 'viajando', 'feriado', 'recesso']);

/** The title of an all-day event says the professional is away. */
export const isDayOff = (title: string): boolean =>
  words(title).some((word) => DAY_OFF_WORDS.has(word));

/** Overlapping or touching intervals joined, oldest first, as Google's own busy list comes. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const one of [...intervals].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const last = merged.at(-1);
    if (last && one.start <= last.end) {
      if (one.end > last.end) last.end = one.end;
    } else merged.push({ start: one.start, end: one.end });
  }
  return merged;
}
