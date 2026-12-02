import { dayOf, lastDayOf } from './agenda-dates';

// Geometry of the week grid: minutes of the tenant's day (RN-58) and side-by-side lanes.

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAY_END = HOURS_PER_DAY * MINUTES_PER_HOUR;
const HOUR_LOCALE = 'en-GB';
const CLOCK = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
/** The grid always shows at least this working day, so a quiet week still reads as a day. */
export const DEFAULT_HOURS = { first: 8, last: 19 } as const;

export interface Span {
  startsAt: string;
  endsAt: string;
}

/** Minutes after the tenant's midnight. */
export function minuteOf(instant: string, timezone: string): number {
  const [hour = 0, minute = 0] = new Date(instant)
    .toLocaleTimeString(HOUR_LOCALE, { ...CLOCK, timeZone: timezone })
    .split(':')
    .map(Number);
  return hour * MINUTES_PER_HOUR + minute;
}

/** The part of a span inside one day, in minutes; null when it misses the day. */
export function clipToDay(
  span: Span,
  day: string,
  timezone: string,
): { start: number; end: number } | null {
  const first = dayOf(span.startsAt, timezone);
  const last = lastDayOf(span.endsAt, timezone);
  if (day < first || day > last) return null;
  const start = day === first ? minuteOf(span.startsAt, timezone) : 0;
  const endMinute = minuteOf(span.endsAt, timezone);
  const end = day === last && endMinute > 0 ? endMinute : DAY_END;
  return { start, end };
}

/** First and last hour on screen: the default day, widened to fit every appointment. */
export function hourRange(spans: readonly { start: number; end: number }[]) {
  const first = Math.min(
    DEFAULT_HOURS.first,
    ...spans.map((s) => Math.floor(s.start / MINUTES_PER_HOUR)),
  );
  const last = Math.max(
    DEFAULT_HOURS.last,
    ...spans.map((s) => Math.ceil(s.end / MINUTES_PER_HOUR)),
  );
  return { first: Math.max(0, first), last: Math.min(HOURS_PER_DAY, last) };
}

export interface Placed<T> {
  item: T;
  start: number;
  end: number;
  lane: number;
  lanes: number;
}

/**
 * Overlapping spans share the column side by side: each cluster of overlaps gets as many lanes
 * as it needs, and each span the first lane free at its start.
 */
export function placeLanes<T>(spans: readonly Omit<Placed<T>, 'lane' | 'lanes'>[]): Placed<T>[] {
  const sorted = spans.toSorted((a, b) => a.start - b.start || b.end - a.end);
  const placed: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let laneEnds: number[] = [];
  const close = () => {
    for (const one of cluster) one.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const span of sorted) {
    if (cluster.length > 0 && span.start >= Math.max(...laneEnds)) close();
    const free = laneEnds.findIndex((end) => end <= span.start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = span.end;
    const one = { ...span, lane, lanes: 1 };
    cluster.push(one);
    placed.push(one);
  }
  close();
  return placed;
}
