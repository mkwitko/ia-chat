import { modelKey } from '@app/ai';
import {
  addCost,
  formatUsd,
  callCost,
  TOKENS,
  ZERO_COST,
  type Cost,
  type RouteTable,
} from '@app/ai/lab';
import type { LabRecord } from './job.ts';
import { estimateCost, type ReviewJudge } from './review-judge.ts';

// H-85: cost of a run before it runs. From the conversations already measured (their ai_usage
// rows plus the free-tier Neurons) when there are any; otherwise from the battery's token guesses.

export interface EstimatePlan {
  routes: RouteTable;
  patient: string;
  judge: string;
  turns: number;
}

/** Planning guess for one conversation: `turns` assistant calls, one less patient, one judge. */
export function plannedCost(plan: EstimatePlan): Cost {
  const assistant = modelKey(plan.routes.conversation.primary);
  const calls = (model: string, n: number, [input, output]: readonly [number, number]) =>
    callCost(model, { input: n * input, output: n * output });
  return [
    calls(assistant, plan.turns, [TOKENS.assistantInput, TOKENS.assistantOutput]),
    calls(plan.patient, plan.turns - 1, [TOKENS.patientInput, TOKENS.patientOutput]),
    calls(plan.judge, 1, [TOKENS.judgeInput, TOKENS.judgeOutput]),
  ].reduce(addCost, ZERO_COST);
}

/** Mean measured cost per conversation, or null before any live conversation. */
export function measuredCost(records: readonly LabRecord[]): Cost | null {
  const live = records.filter(
    (record) => BigInt(record.microUsd) > ZERO_COST.microUsd || record.neurons > 0,
  );
  if (!live.length) return null;
  const total = live.reduce(
    (sum, record) => addCost(sum, { neurons: record.neurons, microUsd: BigInt(record.microUsd) }),
    ZERO_COST,
  );
  const n = BigInt(live.length);
  return { neurons: Math.ceil(total.neurons / live.length), microUsd: total.microUsd / n };
}

/** Judge prompt size before any conversation of the run was judged (lab batch 8: ~9.7k). */
const DEFAULT_JUDGE_CHARS = 12_000;

/**
 * H-99: what a conversation holds for its judge, the judge's own pre-call estimate (two attempts)
 * for the longest judge input already recorded. Without a judge (replay), nothing.
 */
export function judgeReserve(judge: ReviewJudge | undefined, records: readonly LabRecord[]): Cost {
  if (!judge) return ZERO_COST;
  const sizes = records.flatMap((record) =>
    record.judgeInput ? [judge.chars(record.judgeInput)] : [],
  );
  return estimateCost(judge.model, Math.max(DEFAULT_JUDGE_CHARS, ...sizes));
}

export function times(cost: Cost, n: number): Cost {
  return { neurons: cost.neurons * n, microUsd: cost.microUsd * BigInt(n) };
}

export function costLine(label: string, cost: Cost): string {
  return `${label}: ${formatUsd(cost.microUsd)} no gateway + ${String(cost.neurons)} Neurons`;
}
