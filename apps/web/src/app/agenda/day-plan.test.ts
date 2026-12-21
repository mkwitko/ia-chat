import { describe, expect, it } from 'vitest';
import { DEFAULT_PAUSE, planOf, simplified, withPlan, type SimplePlan } from './day-plan';
import { validWindows } from './rules-model';

const win = (weekday: number, start: string, end: string) => ({ weekday, start, end });

describe('day plan', () => {
  it('reads no window as closed, one as plain hours, two as hours with a pause', () => {
    expect(planOf([], 1)).toEqual({ kind: 'closed' });
    expect(planOf([win(1, '08:00', '18:00')], 1)).toEqual({
      kind: 'simple',
      start: '08:00',
      end: '18:00',
      pause: null,
    });
    expect(planOf([win(1, '08:00', '12:00'), win(1, '13:00', '18:00')], 1)).toEqual({
      kind: 'simple',
      start: '08:00',
      end: '18:00',
      pause: { start: '12:00', end: '13:00' },
    });
  });

  it('keeps three or more windows as they are', () => {
    const windows = [win(2, '08:00', '10:00'), win(2, '11:00', '13:00'), win(2, '15:00', '18:00')];
    expect(planOf(windows, 2)).toEqual({ kind: 'many', windows });
  });

  it('round-trips a plan and only replaces that day', () => {
    const plan: SimplePlan = { kind: 'simple', start: '08:00', end: '18:00', pause: DEFAULT_PAUSE };
    const rules = withPlan([win(3, '09:00', '10:00')], 1, plan);
    expect(rules).toEqual([
      win(3, '09:00', '10:00'),
      win(1, '08:00', '12:00'),
      win(1, '13:00', '18:00'),
    ]);
    expect(planOf(rules, 1)).toEqual(plan);
    expect(
      withPlan(rules, 1, { ...plan, pause: null }).filter((r) => r.weekday === 1),
    ).toHaveLength(1);
  });

  it('a pause outside the day or inverted makes the week invalid', () => {
    const plan: SimplePlan = { kind: 'simple', start: '08:00', end: '18:00', pause: DEFAULT_PAUSE };
    expect(validWindows(withPlan([], 1, plan))).toBe(true);
    const late = { ...plan, pause: { start: '17:00', end: '19:00' } };
    expect(validWindows(withPlan([], 1, late))).toBe(false);
    const early = { ...plan, pause: { start: '07:00', end: '09:00' } };
    expect(validWindows(withPlan([], 1, early))).toBe(false);
    const inverted = { ...plan, pause: { start: '13:00', end: '12:00' } };
    expect(validWindows(withPlan([], 1, inverted))).toBe(false);
  });

  it('simplifies many windows to first start and last end', () => {
    const windows = [win(2, '08:00', '10:00'), win(2, '11:00', '13:00'), win(2, '15:00', '18:00')];
    expect(simplified(windows)).toEqual({
      kind: 'simple',
      start: '08:00',
      end: '18:00',
      pause: null,
    });
  });
});
