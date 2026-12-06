import { Verdict } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import type { LabRecord } from './record.ts';
import { nextStreak, readStreak, realFailure, streakMarker } from './streak.ts';

// H-96: days in a row without a real product failure, carried in the issue comments.

const DAY = '2026-12-06';
const YESTERDAY = '2026-12-05';

describe('streak', () => {
  it('reads the last marker back from the issue text', () => {
    const old = streakMarker({ day: '2026-12-04', streak: 1, before: 0 });
    const last = streakMarker({ day: YESTERDAY, streak: 2, before: 1 });
    expect(readStreak(`corpo\n${old}\ncomentário\n${last}`)).toEqual({
      day: YESTERDAY,
      streak: 2,
      before: 1,
    });
    expect(readStreak('sem marcador')).toBeNull();
    expect(readStreak('<!-- lab-streak {"day":1} -->')).toBeNull();
  });

  it('adds a clean day to yesterday, resets on a failure or a missed day', () => {
    const yesterday = { day: YESTERDAY, streak: 4, before: 3 };
    expect(nextStreak(yesterday, DAY, false).streak).toBe(5);
    expect(nextStreak(yesterday, DAY, true).streak).toBe(0);
    expect(nextStreak({ ...yesterday, day: '2026-12-01' }, DAY, false).streak).toBe(1);
    expect(nextStreak(null, DAY, false).streak).toBe(1);
  });

  it('recounts a second run on the same day from that day’s base', () => {
    const first = nextStreak({ day: YESTERDAY, streak: 4, before: 3 }, DAY, true);
    expect(nextStreak(first, DAY, false)).toEqual({ day: DAY, streak: 5, before: 4 });
  });
});

describe('real failure', () => {
  const base = { findings: [], checks: [] } as unknown as LabRecord;
  const judge = (failures: string[]) => ({
    verdict: failures.length ? Verdict.fail : Verdict.pass,
    failures,
    note: '',
  });

  it('counts a text check, a confirmed failure and an unconfirmed free failure', () => {
    expect(realFailure({ ...base, textChecks: ['too_long: x'], judge: null })).toBe('too_long: x');
    const confirmed = {
      ...base,
      judge: judge(['repeated']),
      strong: { ...judge(['repeated']), model: 'm', microUsd: '1' },
    };
    expect(realFailure(confirmed)).toBe('repeated');
    expect(realFailure({ ...base, judge: judge(['repeated']) })).toBe(
      'repeated (sem segundo juiz com voto)',
    );
  });

  it('a shadow second opinion leaves the free failure unconfirmed', () => {
    const strong = { ...judge([]), model: 'm', microUsd: '1', shadow: true };
    expect(realFailure({ ...base, judge: judge(['repeated']), strong })).toBe(
      'repeated (sem segundo juiz com voto)',
    );
  });

  it('does not count what the second judge overruled, nor a heuristic check alone', () => {
    const overruled = {
      ...base,
      judge: judge(['repeated']),
      strong: { ...judge([]), model: 'm', microUsd: '1' },
    };
    expect(realFailure(overruled)).toBeNull();
    expect(realFailure({ ...base, checks: ['repeated: x'], judge: judge([]) })).toBeNull();
  });
});
