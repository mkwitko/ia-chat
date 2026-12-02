import * as z from 'zod';
import { agreement, type Agreement, type Pair } from './agreement.ts';
import type { Projection } from './cost.ts';
import type { GoldenCase, LabeledCase } from './golden.ts';
import { failureKindSchema, verdictSchema } from './taxonomy.ts';
import { Speaker, type Line } from './transcript.ts';
import type { JudgeExample } from './verdict-judge.ts';

// H-72: judge calibration on the golden set. Pure parts: which cases still need the judge, the
// pairs (owner × judge), the printed report and the disagreements turned into examples.

/** Planning guess per judged case: rules, taxonomy, examples, facts and a short conversation. */
export const JUDGE_INPUT_TOKENS = 3500;
export const JUDGE_OUTPUT_TOKENS = 200;

export const calibrationRecordSchema = z.object({
  id: z.string(),
  model: z.string(),
  verdict: verdictSchema,
  failures: z.array(failureKindSchema),
  note: z.string(),
});
export type CalibrationRecord = z.infer<typeof calibrationRecordSchema>;

/** The reply under judgment closes the conversation, as the judge reads it. */
export function caseLines(item: GoldenCase): Line[] {
  return [...item.lines, { speaker: Speaker.clinic, text: item.reply }];
}

/** Labeled cases this judge model has not graded yet (a run resumes where it stopped). */
export function pending(
  cases: readonly LabeledCase[],
  records: readonly CalibrationRecord[],
  model: string,
): LabeledCase[] {
  const done = new Set(records.filter((r) => r.model === model).map((r) => r.id));
  return cases.filter((item) => !done.has(item.id));
}

export function calibrationProjection(cases: number, model: string): Projection {
  return {
    role: 'juiz',
    model,
    calls: cases,
    inputPerCall: JUDGE_INPUT_TOKENS,
    outputPerCall: JUDGE_OUTPUT_TOKENS,
  };
}

export function pairsFrom(
  cases: readonly LabeledCase[],
  records: readonly CalibrationRecord[],
  model: string,
): Pair[] {
  const byId = new Map(records.filter((r) => r.model === model).map((r) => [r.id, r]));
  return cases.flatMap((item) => {
    const record = byId.get(item.id);
    if (!record) return [];
    return [
      {
        id: item.id,
        human: { verdict: item.label.verdict, kinds: item.label.kinds },
        judge: { verdict: record.verdict, kinds: record.failures, note: record.note },
      },
    ];
  });
}

const PERCENT = 100;
const KAPPA_DIGITS = 2;
const percent = (value: number | null) =>
  value === null ? '—' : `${String(Math.round(value * PERCENT))}%`;

export function reportLines(result: Agreement): string[] {
  const kinds = result.kinds
    .filter((score) => score.support > 0 || score.precision !== null)
    .map(
      (score) =>
        `  ${score.kind}: precisão ${percent(score.precision)}, revocação ${percent(score.recall)} (${String(score.support)} do dono)`,
    );
  const misses = result.disagreements.map(
    ({ id, human, judge }) =>
      `  ${id}: dono ${human.verdict} [${human.kinds.join(', ')}] × juiz ${judge.verdict} [${judge.kinds.join(', ')}] — ${judge.note}`,
  );
  return [
    `Casos: ${String(result.cases)}; acerto do veredito ${percent(result.accuracy)}; kappa de Cohen ${result.kappa.toFixed(KAPPA_DIGITS)}`,
    'Por tipo de falha:',
    ...kinds,
    `Discordâncias (${String(misses.length)}):`,
    ...misses,
  ];
}

export function calibrationReport(
  cases: readonly LabeledCase[],
  records: readonly CalibrationRecord[],
  model: string,
): Agreement {
  return agreement(pairsFrom(cases, records, model));
}

/** Each disagreement as a few-shot candidate with the owner's answer (the owner curates it). */
export function toExamples(
  cases: readonly LabeledCase[],
  disagreeing: readonly Pair[],
): JudgeExample[] {
  const ids = new Set(disagreeing.map((pair) => pair.id));
  return cases
    .filter((item) => ids.has(item.id))
    .map((item) => ({
      lines: caseLines(item),
      verdict: item.label.verdict,
      failures: item.label.kinds,
      note: item.label.note,
    }));
}
