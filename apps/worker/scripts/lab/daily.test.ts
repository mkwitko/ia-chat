import { describe, expect, it } from 'vitest';
import { LabProfile } from './cell.ts';
import { DailyTrack, DAILY_TOTAL, dailyShare, dailyWindow, dayNumber, trackOf } from './daily.ts';
import { MIN_EVALUATED, nextStreak, unchangedStreak } from './streak.ts';
import { Collection, planBehavior, planChaos, planHunt, planJobs } from './plan.ts';

// H-89: the daily loop's rotation is stateless and walks every track end to end.

const DAY = dayNumber(new Date('2026-12-05T08:30:00Z'));

function coveredAfter(length: number, size: number): number {
  const all = Array.from({ length }, (_, index) => index);
  const seen = new Set<number>();
  let days = 0;
  while (seen.size < length) {
    for (const item of dailyWindow(all, DAY + days, size)) seen.add(item);
    days += 1;
  }
  return days;
}

describe('daily rotation', () => {
  it('is the same window for the same day and moves on the next', () => {
    const all = ['a', 'b', 'c', 'd', 'e'];
    expect(dailyWindow(all, DAY, 2)).toEqual(dailyWindow(all, DAY, 2));
    expect(dailyWindow(all, DAY, 2)).not.toEqual(dailyWindow(all, DAY + 1, 2));
    expect(dailyWindow(all, DAY, 9)).toHaveLength(all.length);
    expect(dailyWindow([], DAY, 3)).toEqual([]);
  });

  it('covers every job of a list in ceil(length / size) days', () => {
    expect(coveredAfter(10, 3)).toBe(4);
    expect(coveredAfter(640, 6)).toBe(107);
  });

  it('covers every track, the matrix and the pilot cell x persona pairs included', () => {
    const total = DAILY_TOTAL;
    const tracks = [
      { track: DailyTrack.configurational, jobs: planJobs() },
      { track: DailyTrack.pilot, jobs: planJobs(undefined, LabProfile.pilot) },
      { track: DailyTrack.adversarial, jobs: planChaos() },
      { track: DailyTrack.behavioral, jobs: planBehavior() },
      { track: DailyTrack.bugHunt, jobs: planHunt() },
    ];
    for (const { track, jobs } of tracks) {
      const size = dailyShare(track, total);
      const days = Math.ceil(jobs.length / size);
      const ids = new Set(
        Array.from({ length: days }, (_, day) => dailyWindow(jobs, DAY + day, size))
          .flat()
          .map((job) => job.id),
      );
      expect(ids.size).toBe(new Set(jobs.map((job) => job.id)).size);
    }
  });

  it('splits the day without going over its size', () => {
    const total = DAILY_TOTAL;
    const day = Object.values(DailyTrack).reduce((sum, track) => sum + dailyShare(track, total), 0);
    expect(day).toBeLessThanOrEqual(total);
    expect(dailyShare(DailyTrack.bugHunt, 1)).toBe(1);
  });

  it('maps a collection and profile to its track', () => {
    expect(trackOf(Collection.configurational, LabProfile.pilot)).toBe(DailyTrack.pilot);
    expect(trackOf(Collection.configurational, LabProfile.battery)).toBe(
      DailyTrack.configurational,
    );
    expect(trackOf(Collection.bugHunt, LabProfile.pilot)).toBe(DailyTrack.bugHunt);
  });
});

describe('empty daily run', () => {
  it('does not count a run that evaluated nothing: the streak stays, no reset', () => {
    const yesterday = { day: '2026-12-06', streak: 4, before: 3 };
    expect(unchangedStreak(yesterday, '2026-12-07').streak).toBe(4);
    expect(unchangedStreak(null, '2026-12-07').streak).toBe(0);
    expect(nextStreak(yesterday, '2026-12-07', false).streak).toBe(5);
    expect(MIN_EVALUATED).toBeGreaterThan(0);
  });
});
