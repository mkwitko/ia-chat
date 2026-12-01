import { describe, expect, it } from 'vitest';
import { DayPhase, dayRingOf } from './day-ring-model';

const at = (hour: number) => `2026-11-30T${String(hour).padStart(2, '0')}:00:00.000Z`;
const now = (hour: number) => Date.parse(at(hour));

describe('day ring', () => {
  it('is free with nothing booked', () => {
    expect(dayRingOf([], now(10))).toEqual({
      phase: DayPhase.free,
      progress: 0,
      marks: [],
      next: null,
    });
  });

  it('spans first start to last end, with the next time and the arc up to now', () => {
    // 9h, 11h and 12h: the span is 9h to 13h (4 h); at 11h30 the next is 12h.
    const ring = dayRingOf([at(12), at(9), at(11)], now(11) + 30 * 60 * 1000);
    expect(ring.phase).toBe(DayPhase.running);
    expect(ring.next).toBe(at(12));
    expect(ring.progress).toBeCloseTo(2.5 / 4);
    expect(ring.marks).toEqual([
      { at: 0, past: true },
      { at: 0.5, past: true },
      { at: 0.75, past: false },
    ]);
  });

  it('closes the day once the last one has started', () => {
    const ring = dayRingOf([at(9), at(11)], now(11));
    expect(ring).toMatchObject({ phase: DayPhase.done, progress: 1, next: null });
  });

  it('starts at zero before the first one', () => {
    expect(dayRingOf([at(9)], now(7))).toMatchObject({ progress: 0, next: at(9) });
  });
});
