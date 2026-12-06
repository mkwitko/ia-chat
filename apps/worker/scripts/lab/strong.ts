import { callCost, Verdict, type Budget, type Cost, type JudgeOutput } from '@app/ai/lab';
import type { LabRecord } from './record.ts';
import { demote, type TextCheck } from './text-checks.ts';

// H-96 (owner, 06/12/2026): the free judge over-flags, so a conversation it fails is judged once
// more by a paid model through the Vercel AI Gateway. Authoritative, that answer is the verdict;
// in shadow it is only recorded next to the free one. A safety tag always fails the free verdict
// (no check demotes it), so it always gets the second opinion. The day's spend is capped in code:
// past the cap the re-judging stops, the run does not, and the rest stay unconfirmed.

/**
 * Calibration (06/12/2026, spec 04 "Segundo juiz"): agreement with the hand triage on product vs
 * not, Haiku 5.5 43/84, Gemini 3.8 Flash 10/14, Sonnet 5.5 5/9. None reached the 90% the owner
 * set, so the best one runs in shadow until a recalibration passes (then --authoritative).
 */
export const STRONG_JUDGE = 'google/gemini-3.8-flash';
export const DEFAULT_MAX_STRONG_USD = 0.05;
/** Characters per token for the pre-call estimate (Portuguese runs near 3.5; err high). */
const CHARS_PER_TOKEN = 3;
const OUTPUT_TOKENS = 400;
/** judgeLines asks again once when the answer does not parse: the estimate covers both calls. */
const ATTEMPTS = 2;

/** Failed by the free judge (after the deterministic demotions) and not judged again yet. */
export const needsSecondOpinion = (record: LabRecord): boolean =>
  record.judge?.verdict === Verdict.fail && !record.strong;

/** What the next call may cost, from the prompt size, before it is made. */
export const estimateCost = (model: string, promptChars: number): Cost =>
  callCost(model, {
    input: ATTEMPTS * Math.ceil(promptChars / CHARS_PER_TOKEN),
    output: ATTEMPTS * OUTPUT_TOKENS,
  });

export interface Judged {
  output: JudgeOutput;
  microUsd: bigint;
}

export interface StrongDeps {
  model: string;
  budget: Budget;
  /** The prompt's size and the call itself, for one record. */
  prepare: (record: LabRecord) => Promise<{ chars: number; judge: () => Promise<Judged> }>;
  /** Checks that passed for the record: their tags become advisory here too. */
  passed: (record: LabRecord) => readonly TextCheck[];
  /** The answer becomes the verdict; false records it in shadow. */
  authoritative: boolean;
}

export const Outcome = { kept: 'kept', judged: 'judged', capped: 'capped' } as const;

export type StrongResult =
  | { kind: typeof Outcome.kept; record: LabRecord }
  | { kind: typeof Outcome.judged; record: LabRecord }
  | { kind: typeof Outcome.capped; record: LabRecord; reason: string };

export async function secondOpinion(record: LabRecord, deps: StrongDeps): Promise<StrongResult> {
  if (!needsSecondOpinion(record)) return { kind: Outcome.kept, record };
  const { chars, judge } = await deps.prepare(record);
  const reason = deps.budget.stopReason(estimateCost(deps.model, chars));
  if (reason) return { kind: Outcome.capped, record, reason };
  // The judge charges each call to the budget itself (paid-judge.ts), a failed one too.
  const judged = await judge();
  return { kind: Outcome.judged, record: withStrong(record, judged, deps) };
}

function withStrong(record: LabRecord, { output, microUsd }: Judged, deps: StrongDeps): LabRecord {
  const { judge, advisory } = demote(output, deps.passed(record));
  const shadow = !deps.authoritative;
  const strong = { ...judge, model: deps.model, microUsd: String(microUsd), shadow };
  if (shadow) return { ...record, strong };
  const failedElsewhere =
    record.findings.length > 0 || record.checks.length > 0 || (record.textChecks?.length ?? 0) > 0;
  return {
    ...record,
    strong,
    advisory: [...new Set([...(record.advisory ?? []), ...advisory])],
    passed: !failedElsewhere && judge.verdict === Verdict.pass,
  };
}
