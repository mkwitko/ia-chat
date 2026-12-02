import type { Interval } from './slots.ts';

// Spec 10, "Agenda": Google's busy times shown as "ocupado". Our own appointments are events we
// wrote to that calendar, so they come back from freeBusy too (often merged with a meeting right
// next to them); cutting them out leaves only what the professional booked outside the app.

/** The parts of the busy intervals not covered by our appointments, oldest first. */
export function busyOutsideOwn(busy: readonly Interval[], own: readonly Interval[]): Interval[] {
  const cuts = [...own].sort(byStart);
  return busy.flatMap((interval) => cuts.reduce(subtract, [interval])).sort(byStart);
}

const byStart = (a: Interval, b: Interval) => a.start.getTime() - b.start.getTime();

function subtract(pieces: Interval[], cut: Interval): Interval[] {
  return pieces.flatMap((piece) => {
    if (cut.end <= piece.start || piece.end <= cut.start) return [piece];
    const left = cut.start > piece.start ? [{ start: piece.start, end: cut.start }] : [];
    const right = cut.end < piece.end ? [{ start: cut.end, end: piece.end }] : [];
    return [...left, ...right];
  });
}

const TITLE_SEPARATOR = ' · ';

/**
 * The titles of the events behind a busy interval (owner, 02/12/2026: "ocupado" alone says
 * nothing). Empty when no titled event overlaps it; then the panel keeps "Ocupado".
 */
export function busyTitle(
  busy: Interval,
  events: readonly { start: Date; end: Date; title: string }[],
): string {
  const titles = events
    .filter((event) => event.start < busy.end && busy.start < event.end)
    .map((event) => event.title);
  return [...new Set(titles)].join(TITLE_SEPARATOR);
}
