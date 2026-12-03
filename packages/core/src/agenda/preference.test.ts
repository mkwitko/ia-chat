import { describe, expect, it } from 'vitest';
import { DayPeriod, matchesPreference, pickPreferred } from './preference.ts';

const SP = 'America/Sao_Paulo';
const HOUR_MS = 3_600_000;
// Mon 2027-01-04 00:00 in Sao Paulo (UTC-3).
const MONDAY_MIDNIGHT = Date.parse('2027-01-04T03:00:00Z');
const FRIDAY = 5;
const at = (day: number, hour: number) => {
  const start = new Date(MONDAY_MIDNIGHT + (day * 24 + hour) * HOUR_MS);
  return { start, end: new Date(start.getTime() + HOUR_MS) };
};
// Monday to Friday, 09:00, 14:00 and 19:00.
const week = [0, 1, 2, 3, 4].flatMap((day) => [9, 14, 19].map((hour) => at(day, hour)));
const hours = (slots: { start: Date }[]) =>
  slots.map((slot) => slot.start.toISOString().slice(5, 16));

describe('matchesPreference (H-80)', () => {
  it('without a preference nothing is preferred', () => {
    expect(matchesPreference(at(0, 14), { weekdays: [] }, SP)).toBe(false);
  });

  it('needs both the period and the weekday when both are set', () => {
    const pref = { period: DayPeriod.afternoon, weekdays: [FRIDAY] };
    expect(matchesPreference(at(4, 14), pref, SP)).toBe(true);
    expect(matchesPreference(at(4, 9), pref, SP)).toBe(false);
    expect(matchesPreference(at(0, 14), pref, SP)).toBe(false);
  });
});

describe('pickPreferred (H-80)', () => {
  it('offers the preferred slots first and fills the rest with the others', () => {
    const picked = pickPreferred(
      week,
      { period: DayPeriod.afternoon, weekdays: [] },
      {
        timezone: SP,
        max: 6,
      },
    );
    const preferred = picked.filter((item) => item.preferred);
    expect(preferred).toHaveLength(5);
    expect(hours(preferred.map((item) => item.slot))).toEqual([
      '01-04T17:00',
      '01-05T17:00',
      '01-06T17:00',
      '01-07T17:00',
      '01-08T17:00',
    ]);
    expect(picked).toHaveLength(6);
  });

  it('keeps the options in time order', () => {
    const picked = pickPreferred(week, { weekdays: [FRIDAY] }, { timezone: SP, max: 6 });
    const times = picked.map((item) => item.slot.start.getTime());
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    expect(picked.filter((item) => item.preferred)).toHaveLength(3);
  });

  it('is the plain spread when there is no preference', () => {
    const picked = pickPreferred(week, { weekdays: [] }, { timezone: SP, max: 6 });
    expect(picked).toHaveLength(6);
    expect(picked.every((item) => !item.preferred)).toBe(true);
  });

  it('only preferred options when they fill the list', () => {
    const picked = pickPreferred(
      week,
      { period: DayPeriod.morning, weekdays: [] },
      {
        timezone: SP,
        max: 3,
      },
    );
    expect(picked.every((item) => item.preferred)).toBe(true);
  });
});
