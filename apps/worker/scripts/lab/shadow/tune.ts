import type { Scored } from './answers.ts';
import { Split } from './labels.ts';
import { ShadowQuestion } from './questions.ts';

// H-85 Jev shadow, tuning: the yes/no thresholds are chosen on the dev split only. It refuses
// any other split at run time, and a test keeps every tuning file from naming the protected one.

export const BINARY = [ShadowQuestion.human, ShadowQuestion.clinical] as const;
export type Binary = (typeof BINARY)[number];
export type Thresholds = Record<Binary, number>;

const STEPS = 19; // 0.05 … 0.95
const STEP = 0.05;
export const DEFAULT_THRESHOLD = 0.5;
const HALF = 2;

export class TuningSplitError extends Error {}

/** Per question, the threshold with the best F1 on dev (ties: the lower one, fewer misses). */
export function tuneThresholds(dev: readonly Scored[]): Thresholds {
  if (dev.some((item) => item.answer.split !== Split.dev))
    throw new TuningSplitError('thresholds are tuned on the dev split only');
  const best = (question: Binary) => {
    const candidates = Array.from({ length: STEPS }, (_, index) => (index + 1) * STEP);
    return candidates.reduce(
      (chosen, threshold) =>
        f1At(dev, question, threshold) > f1At(dev, question, chosen) ? threshold : chosen,
      DEFAULT_THRESHOLD,
    );
  };
  return {
    [ShadowQuestion.human]: best(ShadowQuestion.human),
    [ShadowQuestion.clinical]: best(ShadowQuestion.clinical),
  };
}

export function binaryCounts(items: readonly Scored[], question: Binary, threshold: number) {
  const said = (item: Scored) => (item.answer[question] ?? 0) >= threshold;
  return {
    tp: items.filter((item) => item.label[question] && said(item)).length,
    fp: items.filter((item) => !item.label[question] && said(item)).length,
    fn: items.filter((item) => item.label[question] && !said(item)).length,
    tn: items.filter((item) => !item.label[question] && !said(item)).length,
  };
}

export function f1At(items: readonly Scored[], question: Binary, threshold: number): number {
  const { tp, fp, fn } = binaryCounts(items, question, threshold);
  return tp ? tp / (tp + (fp + fn) / HALF) : 0;
}
