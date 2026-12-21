import { timeToMinute } from './agenda-dates';
import type { RuleWindow } from './agenda-api';

/** Monday first, the way the professional reads a week; 0 is Sunday (`availability_rules.weekday`). */
export const Weekday = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 } as const;
export const WEEK_ORDER = [
  Weekday.mon,
  Weekday.tue,
  Weekday.wed,
  Weekday.thu,
  Weekday.fri,
  Weekday.sat,
  Weekday.sun,
];

/** The hours a new account starts with. */
export const DEFAULT_WINDOW = { start: '08:00', end: '18:00' } as const;

/** Monday to Friday, the default of a new account. */
export const WORKWEEK: readonly number[] = [
  Weekday.mon,
  Weekday.tue,
  Weekday.wed,
  Weekday.thu,
  Weekday.fri,
];

/** What the week screen edits: the weekly windows and the weekdays "sob consulta" (spec 05). */
export interface Week {
  rules: RuleWindow[];
  onRequest: number[];
}

export const DayState = { open: 'open', onRequest: 'onRequest', closed: 'closed' } as const;
export type DayState = (typeof DayState)[keyof typeof DayState];

/** A weekday on request wins over any window it still carries. */
export function dayState(week: Week, weekday: number): DayState {
  if (week.onRequest.includes(weekday)) return DayState.onRequest;
  return week.rules.some((rule) => rule.weekday === weekday) ? DayState.open : DayState.closed;
}

/** Open gets the default hours when the day has none; closed and on request drop its windows. */
export function withDayState(week: Week, weekday: number, state: DayState): Week {
  const onRequest = week.onRequest.filter((day) => day !== weekday);
  if (state === DayState.open) {
    const has = week.rules.some((rule) => rule.weekday === weekday);
    return {
      onRequest,
      rules: has ? week.rules : applyToDays(week.rules, [weekday], DEFAULT_WINDOW),
    };
  }
  const rules = week.rules.filter((rule) => rule.weekday !== weekday);
  return { rules, onRequest: state === DayState.onRequest ? [...onRequest, weekday] : onRequest };
}

/** Monday's hours (and pause) go to Tuesday to Friday; only when Monday is open. */
export function mondayToWorkdays(week: Week): Week {
  if (dayState(week, Weekday.mon) !== DayState.open) return week;
  const days = WORKWEEK.filter((day) => day !== Weekday.mon);
  return {
    rules: copyDay(week.rules, Weekday.mon, days),
    onRequest: week.onRequest.filter((day) => !days.includes(day)),
  };
}

/** The chosen days get exactly this one window; the other days stay as they were. */
export function applyToDays(
  rules: readonly RuleWindow[],
  days: readonly number[],
  window: { start: string; end: string },
): RuleWindow[] {
  const chosen = new Set(days);
  const kept = rules.filter((rule) => !chosen.has(rule.weekday));
  return [...kept, ...days.map((weekday) => ({ weekday, ...window }))];
}

/** The windows of `from` replace those of each day in `to`; the other days stay as they were. */
export function copyDay(
  rules: readonly RuleWindow[],
  from: number,
  to: readonly number[],
): RuleWindow[] {
  const source = rules.filter((rule) => rule.weekday === from);
  const targets = new Set(to.filter((day) => day !== from));
  const kept = rules.filter((rule) => !targets.has(rule.weekday));
  return [
    ...kept,
    ...[...targets].flatMap((weekday) => source.map((rule) => ({ ...rule, weekday }))),
  ];
}

/** Mirrors the API: each window ends after it starts and those of one day do not overlap. */
export function validWindows(rules: readonly RuleWindow[]): boolean {
  const sorted = rules.toSorted(
    (a, b) => a.weekday - b.weekday || timeToMinute(a.start) - timeToMinute(b.start),
  );
  return sorted.every((rule, index) => {
    if (!rule.start || !rule.end || timeToMinute(rule.start) >= timeToMinute(rule.end))
      return false;
    const next = sorted[index + 1];
    return !(next?.weekday === rule.weekday && timeToMinute(next.start) < timeToMinute(rule.end));
  });
}

/**
 * What the editor starts with: the saved hours, or, with none yet, the Monday-to-Friday
 * window, so the week chart and "Salvar" agree from the start.
 */
export function startingRules(saved: readonly RuleWindow[]): RuleWindow[] {
  if (saved.length === 0) return applyToDays([], WORKWEEK, DEFAULT_WINDOW);
  return saved.toSorted((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
}
