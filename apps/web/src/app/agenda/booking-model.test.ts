import { describe, expect, it } from 'vitest';
import type { Slot } from './agenda-api';
import {
  Period,
  STRIP_DAYS,
  firstDayWithSlots,
  groupByPeriod,
  nextDayWithSlots,
  stripDays,
} from './booking-model';

const ZONE = 'America/Sao_Paulo';
const DAYS = ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
const slot = (startsAt: string): Slot => ({
  startsAt,
  endsAt: startsAt,
  professionalId: 'p1',
  professionalName: 'Ana',
});

describe('stripDays', () => {
  it('starts today and covers 14 days', () => {
    const days = stripDays('2026-12-03', '2026-12-05');
    expect(days).toHaveLength(STRIP_DAYS);
    expect(days[0]).toBe('2026-12-03');
    expect(days.at(-1)).toBe('2026-12-16');
  });

  it('starts at a clicked day beyond the 14', () => {
    expect(stripDays('2026-12-03', '2026-12-28')[0]).toBe('2026-12-28');
  });
});

describe('firstDayWithSlots', () => {
  it('keeps the clicked day when it has slots', () => {
    const counts = new Map([['2026-12-05', 3]]);
    expect(firstDayWithSlots(DAYS, counts, '2026-12-05')).toBe('2026-12-05');
  });

  it('falls to the first day with slots', () => {
    const counts = new Map([
      ['2026-12-03', 0],
      ['2026-12-04', 2],
      ['2026-12-05', 0],
    ]);
    expect(firstDayWithSlots(DAYS, counts, '2026-12-05')).toBe('2026-12-04');
  });

  it('waits while an earlier day is loading', () => {
    const counts = new Map([
      ['2026-12-03', undefined],
      ['2026-12-04', 2],
    ]);
    expect(firstDayWithSlots(DAYS, counts, '2026-12-05')).toBeUndefined();
  });

  it('is undefined when no day has slots', () => {
    const counts = new Map(DAYS.map((day) => [day, 0]));
    expect(firstDayWithSlots(DAYS, counts, '2026-12-03')).toBeUndefined();
  });
});

describe('nextDayWithSlots', () => {
  it('skips closed days after the given one', () => {
    const counts = new Map([
      ['2026-12-03', 4],
      ['2026-12-04', 0],
      ['2026-12-06', 1],
    ]);
    expect(nextDayWithSlots(DAYS, counts, '2026-12-03')).toBe('2026-12-06');
    expect(nextDayWithSlots(DAYS, counts, '2026-12-06')).toBeUndefined();
  });
});

describe('groupByPeriod', () => {
  it('groups by the hour in the tenant zone, in order', () => {
    // 11:30, 12:00 and 19:00 in São Paulo (UTC-3).
    const groups = groupByPeriod(
      [slot('2026-12-04T14:30:00Z'), slot('2026-12-04T15:00:00Z'), slot('2026-12-04T22:00:00Z')],
      ZONE,
    );
    expect(groups.map((group) => [group.period, group.slots.length])).toEqual([
      [Period.morning, 1],
      [Period.afternoon, 1],
      [Period.evening, 1],
    ]);
  });

  it('drops empty periods', () => {
    const groups = groupByPeriod([slot('2026-12-04T15:00:00Z')], ZONE);
    expect(groups.map((group) => group.period)).toEqual([Period.afternoon]);
  });
});
