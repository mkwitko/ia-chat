import { describe, expect, it } from 'vitest';
import {
  applyToDays,
  copyDay,
  dayState,
  DayState,
  mondayToWorkdays,
  startingRules,
  validWindows,
  withDayState,
} from './rules-model';

describe('the same hours on several days', () => {
  it('replaces only the chosen days', () => {
    const rules = [
      { weekday: 1, start: '09:00', end: '12:00' },
      { weekday: 1, start: '14:00', end: '18:00' },
      { weekday: 6, start: '08:00', end: '12:00' },
    ];
    const next = applyToDays(rules, [1, 2], { start: '08:00', end: '17:00' });
    expect(next).toEqual([
      { weekday: 6, start: '08:00', end: '12:00' },
      { weekday: 1, start: '08:00', end: '17:00' },
      { weekday: 2, start: '08:00', end: '17:00' },
    ]);
  });
});

const monday = (start: string, end: string) => ({ weekday: 1, start, end });

describe('weekly windows', () => {
  it('accepts several windows in a day', () => {
    expect(validWindows([monday('09:00', '12:00'), monday('14:00', '18:00')])).toBe(true);
  });

  it('refuses overlaps, inverted windows and empty times', () => {
    expect(validWindows([monday('09:00', '12:00'), monday('11:00', '13:00')])).toBe(false);
    expect(validWindows([monday('12:00', '09:00')])).toBe(false);
    expect(validWindows([monday('', '09:00')])).toBe(false);
  });

  it('windows of different days never clash', () => {
    expect(
      validWindows([monday('09:00', '12:00'), { weekday: 2, start: '09:00', end: '12:00' }]),
    ).toBe(true);
  });
});

describe('copyDay', () => {
  const rules = [
    { weekday: 1, start: '08:00', end: '12:00' },
    { weekday: 1, start: '14:00', end: '18:00' },
    { weekday: 2, start: '09:00', end: '10:00' },
    { weekday: 6, start: '08:00', end: '11:00' },
  ];

  it('gives the target days all the windows of the source day, replacing theirs', () => {
    const next = copyDay(rules, 1, [2, 3]);
    expect(next.filter((rule) => rule.weekday === 2)).toEqual([
      { weekday: 2, start: '08:00', end: '12:00' },
      { weekday: 2, start: '14:00', end: '18:00' },
    ]);
    expect(next.filter((rule) => rule.weekday === 3)).toHaveLength(2);
    expect(next.filter((rule) => rule.weekday === 6)).toHaveLength(1);
  });

  it('closes the target days when the source day is closed', () => {
    expect(copyDay(rules, 4, [1]).some((rule) => rule.weekday === 1)).toBe(false);
  });
});

describe('startingRules', () => {
  it('keeps the saved hours', () => {
    const saved = [{ weekday: 1, start: '10:00', end: '12:00' }];
    expect(startingRules(saved)).toEqual(saved);
  });

  it('starts an empty week as Monday to Friday, 8h to 18h, like the chips', () => {
    const rules = startingRules([]);
    expect(rules.map((rule) => rule.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(rules.map(({ start, end }) => `${start}-${end}`))).toEqual(
      new Set(['08:00-18:00']),
    );
  });
});

describe('day state and the Monday shortcut', () => {
  const week = {
    rules: [
      { weekday: 1, start: '08:00', end: '12:00' },
      { weekday: 1, start: '13:00', end: '18:00' },
      { weekday: 2, start: '09:00', end: '10:00' },
    ],
    onRequest: [3, 6],
  };

  it('reads open, on request and closed', () => {
    expect(dayState(week, 1)).toBe(DayState.open);
    expect(dayState(week, 3)).toBe(DayState.onRequest);
    expect(dayState(week, 4)).toBe(DayState.closed);
  });

  it('opening a closed day gives it the default hours; closing drops its windows', () => {
    const opened = withDayState(week, 4, DayState.open);
    expect(opened.rules).toContainEqual({ weekday: 4, start: '08:00', end: '18:00' });
    expect(withDayState(week, 3, DayState.open).onRequest).toEqual([6]);
    expect(withDayState(week, 1, DayState.closed).rules.some((r) => r.weekday === 1)).toBe(false);
    expect(withDayState(week, 2, DayState.onRequest).onRequest).toEqual([3, 6, 2]);
  });

  it('copies Monday, pause included, to Tuesday-Friday and clears their on-request', () => {
    const next = mondayToWorkdays(week);
    expect(next.rules.filter((r) => r.weekday === 5)).toEqual([
      { weekday: 5, start: '08:00', end: '12:00' },
      { weekday: 5, start: '13:00', end: '18:00' },
    ]);
    expect(next.onRequest).toEqual([6]);
  });

  it('does nothing when Monday is not open', () => {
    const closed = withDayState(week, 1, DayState.closed);
    expect(mondayToWorkdays(closed)).toBe(closed);
  });
});
