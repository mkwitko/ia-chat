import { timeToMinute } from './agenda-dates';
import type { RuleWindow } from './agenda-api';

/** Monday first, the way the professional reads a week; 0 is Sunday (`availability_rules.weekday`). */
const Weekday = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 } as const;
export const WEEK_ORDER = [
  Weekday.mon,
  Weekday.tue,
  Weekday.wed,
  Weekday.thu,
  Weekday.fri,
  Weekday.sat,
  Weekday.sun,
];

export const NEW_WINDOW = { start: '09:00', end: '12:00' } as const;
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
  return saved.length > 0 ? [...saved] : applyToDays([], WORKWEEK, DEFAULT_WINDOW);
}
