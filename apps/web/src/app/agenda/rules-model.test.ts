import { describe, expect, it } from 'vitest';
import { applyQuick, applyToDays, commonWindow, startingRules, validWindows } from './rules-model';

describe('commonWindow', () => {
  it('finds the window most days share', () => {
    const rules = [1, 2, 3].map((weekday) => ({ weekday, start: '08:00', end: '12:00' }));
    rules.push({ weekday: 6, start: '09:00', end: '11:00' });
    expect(commonWindow(rules)).toEqual({
      window: { start: '08:00', end: '12:00' },
      days: [1, 2, 3],
    });
  });

  it('is null without hours', () => {
    expect(commonWindow([])).toBeNull();
  });
});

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

describe('applyQuick', () => {
  const window = { start: '08:00', end: '18:00' };
  it('closes a day just unticked and keeps the untouched ones', () => {
    const rules = [
      { weekday: 1, start: '08:00', end: '18:00' },
      { weekday: 2, start: '08:00', end: '18:00' },
      { weekday: 6, start: '09:00', end: '12:00' },
    ];
    const next = applyQuick(rules, { before: [1, 2], after: [1] }, window);
    expect(next.map((rule) => rule.weekday).toSorted((a, b) => a - b)).toEqual([1, 6]);
  });

  it('gives a new day the window', () => {
    const next = applyQuick([], { before: [], after: [3] }, window);
    expect(next).toEqual([{ weekday: 3, ...window }]);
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
