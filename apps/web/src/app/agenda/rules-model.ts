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
/** The hours "the same on several days" starts with when nothing is saved yet. */
export const DEFAULT_WINDOW = { start: '08:00', end: '18:00' } as const;

/** Monday to Friday, the default of "the same hours on several days". */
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

/**
 * "Same hours on several days", applied as the owner taps (round 3: no separate "apply" button):
 * the chosen days get the window, a day just unticked closes, the other days stay as they were.
 */
export function applyQuick(
  rules: readonly RuleWindow[],
  change: { before: readonly number[]; after: readonly number[] },
  window: { start: string; end: string },
): RuleWindow[] {
  const unticked = new Set(change.before.filter((day) => !change.after.includes(day)));
  const open = rules.filter((rule) => !unticked.has(rule.weekday));
  return applyToDays(open, change.after, window);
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

/** The window most days share (with those days), or null when there are no hours yet. */
export function commonWindow(
  rules: readonly RuleWindow[],
): { window: { start: string; end: string }; days: number[] } | null {
  const byWindow = new Map<string, number[]>();
  for (const rule of rules) {
    const key = `${rule.start}-${rule.end}`;
    byWindow.set(key, [...(byWindow.get(key) ?? []), rule.weekday]);
  }
  const [best] = [...byWindow.entries()].toSorted((a, b) => b[1].length - a[1].length);
  if (!best) return null;
  const [start = '', end = ''] = best[0].split('-');
  return { window: { start, end }, days: best[1] };
}

/**
 * What the editor starts with: the saved hours, or, with none yet, the same Monday-to-Friday
 * window the quick chips show, so the chips, the week chart and "Salvar" all agree from the start.
 */
export function startingRules(saved: readonly RuleWindow[]): RuleWindow[] {
  return saved.length > 0 ? [...saved] : applyToDays([], WORKWEEK, DEFAULT_WINDOW);
}
