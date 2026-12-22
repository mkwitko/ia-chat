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

/** A busy time on the panel: one Google event, or a stretch Google gave no titled event for. */
export interface BusyBlock {
  start: Date;
  end: Date;
  title: string | null;
  /** H-224: the Google event behind the block; null for an untitled stretch. */
  eventId: string | null;
  /** Google's event colour id, or null for the calendar's own colour. */
  color: string | null;
}

/**
 * One block per Google event inside a busy interval (owner, 02/12/2026: three meetings at 10:00,
 * 10:30 and 11:00 are three blocks, not one merged "ocupado"), clipped to the interval. Without
 * any titled event, the interval stays one untitled block.
 */
export function busyBlocks(
  busy: Interval,
  events: readonly { id: string; start: Date; end: Date; title: string; color: string | null }[],
): BusyBlock[] {
  const seen = new Set<string>();
  const blocks = events.flatMap((event) => {
    if (!(event.start < busy.end && busy.start < event.end)) return [];
    const start = event.start > busy.start ? event.start : busy.start;
    const end = event.end < busy.end ? event.end : busy.end;
    const key = `${String(start.getTime())}|${String(end.getTime())}|${event.title}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ start, end, title: event.title, eventId: event.id, color: event.color }];
  });
  return blocks.length > 0 ? blocks : [{ ...busy, title: null, eventId: null, color: null }];
}
