import { describe, expect, it } from 'vitest';
import { createTurnLimiter, SIMULATOR_TURNS_PER_DAY } from './turn-limiter.ts';

const HOUR_MS = 3_600_000;

describe('turn limiter daily cap', () => {
  it('stops at the daily cap even when each hour is under its own', () => {
    let now = 0;
    const limiter = createTurnLimiter(() => now, 30, SIMULATOR_TURNS_PER_DAY);
    let taken = 0;
    for (let hour = 0; hour < 5; hour += 1) {
      now = hour * HOUR_MS;
      for (let turn = 0; turn < 30; turn += 1) if (limiter.take('t')) taken += 1;
    }
    expect(taken).toBe(SIMULATOR_TURNS_PER_DAY);
  });
});
