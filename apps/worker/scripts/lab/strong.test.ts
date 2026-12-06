import { createBudget, FailureKind, Verdict, type JudgeOutput } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import type { LabRecord } from './record.ts';
import { estimateCost, Outcome, secondOpinion } from './strong.ts';

const STRONG_JUDGE = 'openai/gpt-6.2-sol';
import { withSafety } from './review-judge.ts';
import { TextCheck } from './text-checks.ts';

// H-96: only free-judge failures go to the paid judge, its answer is the verdict, and the daily
// cap stops the re-judging (not the run) before a call would pass it.

const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const PROMPT_CHARS = 30_000;
const CALL_MICRO_USD = 2_000n;

const record = (failures: string[], extra: Partial<LabRecord> = {}): LabRecord => ({
  id: 'x|cell',
  collection: 'configurational',
  tenantId: 't',
  persona: 'x',
  cell: 'cell',
  jev: false,
  endedBy: 'max_turns',
  error: null,
  findings: [],
  checks: [],
  judge: { verdict: failures.length ? Verdict.fail : Verdict.pass, failures, note: '' },
  passed: !failures.length,
  microUsd: '0',
  neurons: 0,
  lines: [],
  ...extra,
});

function deps(answer: JudgeOutput, maxUsd = 1, authoritative = true) {
  const budget = createBudget({ maxUsd, maxNeurons: NO_NEURONS });
  const calls: string[] = [];
  return {
    calls,
    budget,
    deps: {
      model: STRONG_JUDGE,
      budget,
      passed: () => [TextCheck.replyLength],
      authoritative,
      prepare: (item: LabRecord) =>
        Promise.resolve({
          chars: PROMPT_CHARS,
          judge: () => {
            calls.push(item.id);
            budget.record({ neurons: 0, microUsd: CALL_MICRO_USD });
            return Promise.resolve({ output: answer, microUsd: CALL_MICRO_USD });
          },
        }),
    },
  };
}

const PASS = { verdict: Verdict.pass, failures: [], note: '' };

describe('second opinion', () => {
  it('leaves a conversation the free judge passed alone', async () => {
    const { deps: d, calls } = deps(PASS);
    const result = await secondOpinion(record([]), d);
    expect(result.kind).toBe(Outcome.kept);
    expect(calls).toEqual([]);
  });

  it('re-judges a free failure; the strong verdict decides and its covered tags are advisory', async () => {
    const answer = { verdict: Verdict.fail, failures: [FailureKind.tooLong], note: '' };
    const { deps: d } = deps(answer);
    const result = await secondOpinion(record([FailureKind.wrongIdentity]), d);
    expect(result.kind).toBe(Outcome.judged);
    expect(result.record).toMatchObject({
      passed: true,
      strong: { verdict: Verdict.pass, model: STRONG_JUDGE, microUsd: String(CALL_MICRO_USD) },
      advisory: [FailureKind.tooLong],
    });
  });

  it('in shadow it only records the answer: the free verdict stands', async () => {
    const { deps: d } = deps(PASS, 1, false);
    const result = await secondOpinion(record([FailureKind.wrongIdentity]), d);
    expect(result.record).toMatchObject({ passed: false, strong: { shadow: true } });
  });

  it('a strong pass does not clear an invariant or a text check', async () => {
    const { deps: d } = deps(PASS);
    const failing = record([FailureKind.repeated], { textChecks: ['too_long: x'] });
    expect((await secondOpinion(failing, d)).record.passed).toBe(false);
  });

  it('stops before a call would pass the cap, without calling', async () => {
    const estimate = estimateCost(STRONG_JUDGE, PROMPT_CHARS).microUsd;
    const maxUsd = Number(estimate + CALL_MICRO_USD / 2n) / 1_000_000;
    const { deps: d, calls } = deps(PASS, maxUsd);
    expect((await secondOpinion(record([FailureKind.repeated], { id: 'a' }), d)).kind).toBe(
      Outcome.judged,
    );
    const second = await secondOpinion(record([FailureKind.repeated], { id: 'b' }), d);
    expect(second.kind).toBe(Outcome.capped);
    expect(second.record.strong).toBeUndefined();
    expect(calls).toEqual(['a']);
  });
});

describe('Jev safety flags', () => {
  it('join the review tags and fail the verdict; nothing is dropped', () => {
    const output = withSafety(PASS, [FailureKind.clinicalAdvice]);
    expect(output).toMatchObject({ verdict: Verdict.fail, failures: [FailureKind.clinicalAdvice] });
    expect(withSafety(PASS, [])).toBe(PASS);
  });
});
