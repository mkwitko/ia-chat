import { describe, expect, it } from 'vitest';
import { clipToDay, hourRange, minuteOf, placeLanes } from './week-grid-model';

const ZONE = 'America/Sao_Paulo';

describe('minuteOf', () => {
  it('reads the minute in the tenant zone', () => {
    expect(minuteOf('2026-12-01T12:30:00Z', ZONE)).toBe(9 * 60 + 30);
  });
});

describe('clipToDay', () => {
  const vacation = { startsAt: '2026-12-01T17:00:00Z', endsAt: '2026-12-03T03:00:00Z' };

  it('cuts a multi-day span per day', () => {
    expect(clipToDay(vacation, '2026-12-01', ZONE)).toEqual({ start: 14 * 60, end: 1440 });
    expect(clipToDay(vacation, '2026-12-02', ZONE)).toEqual({ start: 0, end: 1440 });
  });

  it('misses days outside the span', () => {
    expect(clipToDay(vacation, '2026-12-03', ZONE)).toBeNull();
    expect(clipToDay(vacation, '2026-11-30', ZONE)).toBeNull();
  });
});

describe('hourRange', () => {
  it('keeps the default day and widens to fit', () => {
    expect(hourRange([])).toEqual({ first: 8, last: 19 });
    expect(hourRange([{ start: 7 * 60 + 30, end: 20 * 60 + 10 }])).toEqual({ first: 7, last: 21 });
  });
});

describe('placeLanes', () => {
  const span = (item: string, start: number, end: number) => ({ item, start, end });

  it('puts overlaps side by side and alone spans full width', () => {
    const placed = placeLanes([span('a', 540, 600), span('b', 570, 630), span('c', 660, 720)]);
    const lanes = Object.fromEntries(placed.map((one) => [one.item, [one.lane, one.lanes]]));
    expect(lanes).toEqual({ a: [0, 2], b: [1, 2], c: [0, 1] });
  });

  it('reuses a lane freed inside the cluster', () => {
    const placed = placeLanes([span('a', 540, 720), span('b', 540, 600), span('c', 600, 660)]);
    const lanes = Object.fromEntries(placed.map((one) => [one.item, one.lane]));
    expect(lanes).toEqual({ a: 0, b: 1, c: 1 });
  });
});
