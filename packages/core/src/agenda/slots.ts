import type { NearSlot } from './near-visits.ts';
import { ONE_PERSON } from './people.ts';
import { isOnRequest, overrideFor, type DayOverride, type OnRequest } from './day-rules.ts';
import {
  MS_PER_DAY,
  MS_PER_MINUTE,
  addDays,
  localParts,
  weekdayOf,
  zonedToUtc,
  type LocalDate,
} from './zoned.ts';

// Spec 05, "Cálculo de disponibilidade": a pure function, so the rules are tested without a database.

// Safety stop for a absurd range; the longest advance window is far below this.
const MAX_DAYS = 400;

export interface Interval {
  start: Date;
  end: Date;
}

/** Weekly wall-clock window in the tenant's timezone; weekday 0 = Sunday. */
export interface AvailabilityRule {
  weekday: number;
  startMinute: number;
  endMinute: number;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}

export interface SlotQuery {
  rules: readonly AvailabilityRule[];
  timeOffs: readonly Interval[];
  appointments: readonly Interval[];
  /** Read-only input from the Google sync (E-21). */
  externalBusy: readonly Interval[];
  /** Of one person's visit; the grid follows it, whatever `people` is. */
  durationMinutes: number;
  /** H-273: consecutive visits that must fit from the same start (a couple: 2). */
  people?: number | undefined;
  /** H-226: starts every N minutes from the window start; 0/absent = follow the service duration. */
  startStepMinutes?: number;
  /** H-274: each slot carries the visits of its day. */
  nearVisits?: boolean | undefined;
  /** Slots start inside [from, to). */
  from: Date;
  to: Date;
  now: Date;
  timezone: string;
  /** Hours of single dates, instead of the weekly ones (spec 05). */
  dayOverrides?: readonly DayOverride[];
  /** Weekdays or dates with no automatic slots (spec 05). */
  onRequest?: OnRequest;
}

/** Notice and advance of a date's own hours come from the weekly rule; these apply with none. */
const DEFAULT_NOTICE_MINUTES = 120;
const DEFAULT_ADVANCE_DAYS = 60;

export function availableSlots(query: SlotQuery): NearSlot[] {
  const busy = [...query.timeOffs, ...query.appointments, ...query.externalBusy];
  return localDays(query)
    .flatMap((day) => {
      const free = daySlots(query, day)
        .filter((slot) => slot.start >= query.from && slot.start < query.to)
        .filter((slot) => !busy.some((other) => overlaps(slot, other)))
        .sort(byStart);
      if (!query.nearVisits) return free;
      const dayVisits = visitsOf(query, day);
      return free.map((slot) => ({ ...slot, dayVisits }));
    })
    .sort(byStart);
}

const byStart = (a: Interval, b: Interval) => a.start.getTime() - b.start.getTime();

/** The day's bookings and Google events that touch the working hours (a dinner is no visit). */
function visitsOf(query: SlotQuery, day: LocalDate): Interval[] {
  const windows = rulesOf(query, day).map((rule) => ({
    start: zonedToUtc(day, rule.startMinute, query.timezone),
    end: zonedToUtc(day, rule.endMinute, query.timezone),
  }));
  return [...query.appointments, ...query.externalBusy].filter((visit) =>
    windows.some((window) => overlaps(visit, window)),
  );
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

function sameDay(a: LocalDate, b: LocalDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function localDays({ from, to, timezone }: SlotQuery): LocalDate[] {
  const last = localParts(to, timezone);
  const days: LocalDate[] = [];
  let day: LocalDate = localParts(from, timezone);
  while (days.length < MAX_DAYS) {
    days.push(day);
    if (sameDay(day, last)) break;
    day = addDays(day, 1);
  }
  return days;
}

function daySlots(query: SlotQuery, day: LocalDate): Interval[] {
  if (isOnRequest(query.onRequest, day)) return [];
  return rulesOf(query, day).flatMap((rule) => ruleSlots(query, { rule, day }));
}

function rulesOf(query: SlotQuery, day: LocalDate): AvailabilityRule[] {
  const weekday = weekdayOf(day);
  const override = overrideFor(query.dayOverrides, day);
  if (!override) return query.rules.filter((rule) => rule.weekday === weekday);
  const base = query.rules[0];
  return override.windows.map((window) => ({
    weekday,
    ...window,
    slotIntervalMinutes: base?.slotIntervalMinutes ?? 0,
    minNoticeMinutes: base?.minNoticeMinutes ?? DEFAULT_NOTICE_MINUTES,
    maxAdvanceDays: base?.maxAdvanceDays ?? DEFAULT_ADVANCE_DAYS,
  }));
}

/**
 * Slots sit on a grid from the window start: `startStepMinutes` apart (H-226), else duration + interval.
 * ponytail: a booking off the grid blocks the slots it touches but does not shift the grid.
 */
function ruleSlots(query: SlotQuery, { rule, day }: { rule: AvailabilityRule; day: LocalDate }) {
  const { timezone, durationMinutes, now } = query;
  const visit = durationMinutes * MS_PER_MINUTE;
  const length = visit * (query.people ?? ONE_PERSON);
  const earliest = now.getTime() + rule.minNoticeMinutes * MS_PER_MINUTE;
  const latest = now.getTime() + rule.maxAdvanceDays * MS_PER_DAY;
  const windowEnd = zonedToUtc(day, rule.endMinute, timezone).getTime();
  const step = query.startStepMinutes
    ? query.startStepMinutes * MS_PER_MINUTE
    : visit + rule.slotIntervalMinutes * MS_PER_MINUTE;
  const slots: Interval[] = [];
  for (
    let start = zonedToUtc(day, rule.startMinute, timezone).getTime();
    start + length <= windowEnd;
    start += step
  ) {
    if (start >= earliest && start <= latest) {
      slots.push({ start: new Date(start), end: new Date(start + length) });
    }
  }
  return slots;
}
