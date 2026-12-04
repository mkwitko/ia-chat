import { LabProfile } from './cell.ts';
import { Collection } from './plan.ts';

// H-89: the daily training loop (workflow lab-daily.yml) picks each day's conversations with no
// state: the UTC day number selects a window of each track's job list, and successive days walk
// the list end to end, then wrap. The day's size comes from the judge's free daily quota (one
// judgement per conversation), split across tracks so every track moves every day.

const DAY_MS = 86_400_000;
/** Requests per day on the Gemini free tier, read from the 429 bodies (H-87, 04/12/2026). */
export const GEMINI_RPD: Readonly<Record<string, number>> = {
  '@gemini/gemini-3.6-flash': 20,
  '@gemini/gemini-3.5-flash': 20,
};
/** A model not measured yet gets the lowest daily limit seen. */
const DEFAULT_RPD = 20;
/** Keep a tenth of the quota for retries and a hand-run judgement. */
const HEADROOM = 0.9;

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

/** Conversations per day the judge's free quota allows. */
export const dailyTotal = (judgeModel: string): number =>
  Math.floor((GEMINI_RPD[judgeModel] ?? DEFAULT_RPD) * HEADROOM);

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
