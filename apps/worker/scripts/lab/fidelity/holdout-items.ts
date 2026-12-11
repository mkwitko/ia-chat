import { Split, type GoldItem } from '../gold-set.ts';
import { leakedSnippets } from '../holdout.ts';
import type { FidelityRecord, RunSource } from '../record.ts';
import { Grader } from './grade.ts';
import type { Transcript } from './transcript.ts';

// Owner, 11/12/2026 (H-199): the holdout grows with conversations of the final paid battery. A
// record becomes an item when it was judged (the judge's failed dimensions are its `lab_judge`
// tags, the shape calibration.ts reads) and its transcript was kept. Picked one per scenario,
// spread across the categories, half passed and half failed, none already in a set.

export const DEFAULT_COUNT = 20;
export const ITEM_PREFIX = 'fid|';

const judgeFailures = (record: FidelityRecord): string[] =>
  record.grades
    .filter((grade) => grade.grader === Grader.judge && !grade.passed)
    .map((grade) => grade.metric);

const judged = (record: FidelityRecord): boolean =>
  record.grades.some((grade) => grade.grader === Grader.judge);

/** Candidates of one outcome, taken round-robin over the categories (the spread). */
function roundRobin(records: readonly FidelityRecord[]): FidelityRecord[] {
  const byCategory = Map.groupBy(records, (record) => record.category);
  const queues = [...byCategory.values()];
  const rounds = Math.max(0, ...queues.map((queue) => queue.length));
  return Array.from({ length: rounds }, (_, round) => queues.map((queue) => queue[round]))
    .flat()
    .filter((record): record is FidelityRecord => record !== undefined);
}

/** Failed and passed alternately (failed first); the longer side fills what the other lacks. */
function alternate(failed: FidelityRecord[], passed: FidelityRecord[]): FidelityRecord[] {
  const size = Math.max(failed.length, passed.length);
  return Array.from({ length: size }, (_, i) => [failed[i], passed[i]])
    .flat()
    .filter((record): record is FidelityRecord => record !== undefined);
}

export interface FidelityPick {
  records: readonly FidelityRecord[];
  transcripts: readonly Transcript[];
  existing: readonly GoldItem[];
  count: number;
  /** The prompt's sources: a conversation repeating them stays out (H-137). */
  sources: readonly string[];
  live: RunSource;
  /** Only this model's records (the production model; never a free-tier smoke test). */
  model?: string | undefined;
}

export function fidelityItems(pick: FidelityPick): GoldItem[] {
  const kept = new Map(pick.transcripts.map((transcript) => [transcript.id, transcript]));
  const known = new Set(pick.existing.map((item) => item.id));
  const seen = new Set<string>();
  const fresh = pick.records.filter((record) => {
    const ok =
      record.source === pick.live &&
      (pick.model === undefined || record.run.model === pick.model) &&
      judged(record) &&
      kept.has(record.id) &&
      !known.has(`${ITEM_PREFIX}${record.id}`) &&
      !seen.has(record.scenario);
    if (ok) seen.add(record.scenario);
    return ok;
  });
  const ordered = alternate(
    roundRobin(fresh.filter((record) => !record.passed)),
    roundRobin(fresh.filter((record) => record.passed)),
  );
  const items = ordered.flatMap((record): GoldItem[] => {
    const transcript = kept.get(record.id);
    if (!transcript) return [];
    return [
      {
        id: `${ITEM_PREFIX}${record.id}`,
        split: Split.holdout,
        product: !record.passed,
        input: transcript.input,
        judges: { lab_judge: judgeFailures(record), findings: [], checks: record.failures },
      },
    ];
  });
  const clean = items.filter((item) => !leakedSnippets([item], pick.sources).length);
  return clean.slice(0, pick.count);
}
