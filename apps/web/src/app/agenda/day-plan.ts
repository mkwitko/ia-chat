import type { RuleWindow } from './agenda-api';

/** A lunch break, stored as the gap between two windows of the same day. */
export interface Pause {
  start: string;
  end: string;
}

/**
 * How the week screen reads one day: closed, open from `start` to `end` with an optional pause,
 * or `many` (three or more saved windows, which the simple form cannot show without losing any).
 */
export const PlanKind = { closed: 'closed', simple: 'simple', many: 'many' } as const;

export type DayPlan =
  | { kind: typeof PlanKind.closed }
  | { kind: typeof PlanKind.simple; start: string; end: string; pause: Pause | null }
  | { kind: typeof PlanKind.many; windows: RuleWindow[] };

export type SimplePlan = Extract<DayPlan, { kind: typeof PlanKind.simple }>;

export const DEFAULT_PAUSE: Pause = { start: '12:00', end: '13:00' };

const SIMPLE_MAX_WINDOWS = 2;
const byText = (a: string, b: string) => a.localeCompare(b);

/** Windows keep their saved order (the editor sorts them on load), so typing never reorders fields. */
export function planOf(rules: readonly RuleWindow[], weekday: number): DayPlan {
  const mine = rules.filter((rule) => rule.weekday === weekday);
  const [first, second] = mine;
  if (!first) return { kind: PlanKind.closed };
  if (mine.length > SIMPLE_MAX_WINDOWS) return { kind: PlanKind.many, windows: mine };
  if (!second) return { kind: PlanKind.simple, start: first.start, end: first.end, pause: null };
  return {
    kind: PlanKind.simple,
    start: first.start,
    end: second.end,
    pause: { start: first.end, end: second.start },
  };
}

/** The day's windows become exactly this plan: one window, or two around the pause. */
export function withPlan(
  rules: readonly RuleWindow[],
  weekday: number,
  plan: SimplePlan,
): RuleWindow[] {
  const kept = rules.filter((rule) => rule.weekday !== weekday);
  const { start, end, pause } = plan;
  if (!pause) return [...kept, { weekday, start, end }];
  return [...kept, { weekday, start, end: pause.start }, { weekday, start: pause.end, end }];
}

/** "Simplificar": three or more windows become one, from the first start to the last end. */
export function simplified(windows: readonly RuleWindow[]): SimplePlan {
  const starts = windows.map((one) => one.start).toSorted(byText);
  const ends = windows.map((one) => one.end).toSorted(byText);
  return { kind: PlanKind.simple, start: starts[0] ?? '', end: ends.at(-1) ?? '', pause: null };
}
