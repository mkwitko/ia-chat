import { LabProfile } from './cell.ts';
import { Collection } from './plan.ts';

// H-89: the daily training loop (workflow lab-daily.yml) picks each day's conversations with no
// state: the UTC day number selects a window of each track's job list, and successive days walk
// the list end to end, then wrap. The day's size (DAILY_TOTAL) is split across tracks so every
// track moves every day.

const DAY_MS = 86_400_000;
/**
 * H-97: conversations per day across the tracks. The free judge's quota sized it (18, H-89); with
 * the paid judge (about US$ 0.01 per conversation with the assistant) the tracks get what the
 * US$ 0.35 day leaves after pass^3 (lab-daily.yml), so 12.
 */
export const DAILY_TOTAL = 12;

export const DailyTrack = {
  configurational: 'configurational',
  pilot: 'pilot',
  adversarial: 'adversarial',
  behavioral: 'behavioral',
  bugHunt: 'bug_hunt',
} as const;
export type DailyTrack = (typeof DailyTrack)[keyof typeof DailyTrack];

/** Share of the day per track (out of their sum): the big matrix and the pilot weigh most. */
const WEIGHTS: Readonly<Record<DailyTrack, number>> = {
  configurational: 6,
  pilot: 5,
  adversarial: 3,
  behavioral: 2,
  bug_hunt: 2,
};
const WEIGHT_SUM = Object.values(WEIGHTS).reduce((sum, weight) => sum + weight, 0);

export const dayNumber = (at: Date): number => Math.floor(at.getTime() / DAY_MS);

export function trackOf(collection: Collection, profile: LabProfile): DailyTrack {
  if (collection !== Collection.configurational) return collection;
  return profile === LabProfile.pilot ? DailyTrack.pilot : DailyTrack.configurational;
}

/** This track's part of the day: its weight's share, at least one conversation. */
export const dailyShare = (track: DailyTrack, total: number): number =>
  Math.max(1, Math.floor((total * WEIGHTS[track]) / WEIGHT_SUM));

/** Day `day`'s window of `size` consecutive jobs, wrapping around the list. */
export function dailyWindow<T>(all: readonly T[], day: number, size: number): T[] {
  const count = Math.min(size, all.length);
  return Array.from({ length: count }, (_, k) => all[(day * count + k) % all.length]).filter(
    (item): item is T => item !== undefined,
  );
}
