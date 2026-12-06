import { Verdict } from '@app/ai/lab';
import * as z from 'zod';
import type { LabRecord } from './record.ts';

// H-96: "dias seguidos sem falha real do produto" in the daily issue. No repo commits from CI:
// the state rides in each issue comment as a hidden marker, and the next run reads the last one.
// A real failure: a fixture the tape reproduced, a deterministic text check, a failure the second
// judge confirmed, or a free-judge failure without an authoritative second opinion (shadow, cap
// or error: unconfirmed counts, the conservative reading). A day without a run breaks the streak too: no run, no evidence.

const MARK = 'lab-streak';
const MARKER = /<!-- lab-streak (\{[^}]*\}) -->/gu;
const DAY_MS = 86_400_000;
const ISO_DAY = 10;

const stateSchema = z.object({
  day: z.string(),
  streak: z.number().int().nonnegative(),
  /** The streak through the day before, so a second run on the same day recounts it. */
  before: z.number().int().nonnegative(),
});
export type StreakState = z.infer<typeof stateSchema>;

export const utcDay = (at: Date): string => at.toISOString().slice(0, ISO_DAY);
const dayBefore = (day: string): string => utcDay(new Date(Date.parse(day) - DAY_MS));

/** The last state marker in the previous issue text, or null. */
export function readStreak(text: string): StreakState | null {
  const last = [...text.matchAll(MARKER)].at(-1)?.[1];
  if (!last) return null;
  try {
    return stateSchema.safeParse(JSON.parse(last)).data ?? null;
  } catch {
    return null;
  }
}

/** The streak today builds on: yesterday's, the same day's base on a rerun, else none. */
function baseOf(previous: StreakState | null, day: string): number {
  if (previous?.day === day) return previous.before;
  if (previous?.day === dayBefore(day)) return previous.streak;
  return 0;
}

export function nextStreak(previous: StreakState | null, day: string, failed: boolean) {
  const before = baseOf(previous, day);
  return { day, before, streak: failed ? 0 : before + 1 } satisfies StreakState;
}

export const streakMarker = (state: StreakState): string =>
  `<!-- ${MARK} ${JSON.stringify(state)} -->`;

/** The second judge's answer when it is the verdict (not in shadow). */
const verdictJudge = (record: LabRecord) => (record.strong?.shadow ? undefined : record.strong);

/** Unconfirmed: failed by the free judge, no authoritative second opinion (shadow, cap, error). */
export const unconfirmed = (record: LabRecord): boolean =>
  !verdictJudge(record) && record.judge?.verdict === Verdict.fail;

/** Why this record is a real product failure, or null. */
export function realFailure(record: LabRecord): string | null {
  if (record.textChecks?.length) return record.textChecks.join('; ');
  const strong = verdictJudge(record);
  if (strong?.verdict === Verdict.fail) return strong.failures.join(', ');
  if (unconfirmed(record))
    return `${(record.judge?.failures ?? []).join(', ')} (sem segundo juiz com voto)`;
  return null;
}
