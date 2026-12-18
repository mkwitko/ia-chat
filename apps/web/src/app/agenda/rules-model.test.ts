import { describe, expect, it } from 'vitest';
import { applyToDays, copyDay, startingRules, validWindows } from './rules-model';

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
