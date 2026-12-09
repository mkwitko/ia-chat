import { addCost, callCost, TOKENS, ZERO_COST, type Cost, type JudgeInput } from '@app/ai/lab';
import { estimateCost } from '../review-judge.ts';
import type { EvalScenario } from '../scenario/schema.ts';
import type { BiasPair } from './bias.ts';

// FID-05 (H-147): what `--live` would cost, printed before anything is called, from the price
// table (PRICE_TABLE through callCost) and the battery's token guesses. Each patient turn counts
// two assistant calls (a tool step and the reply); each scenario run one judge call at the size
// of the longest judge prompt recorded in the lab (judge's own two-attempt estimate); each bias
// pair two judge calls. Jev runs on its own TypeSafe key and is not in the price table.

const CALLS_PER_TURN = 2;
/** Judge prompt of a recorded conversation (lab batch 8: ~9.7k characters; err high). */
const SCENARIO_JUDGE_CHARS = 12_000;

export interface LivePlan {
  scenarios: readonly EvalScenario[];
  models: readonly string[];
  repeat: number;
  judgeModel: string;
  pairs: readonly BiasPair[];
  /** The judge's prompt size for an input (review-judge.ts `chars`). */
  chars: (input: JudgeInput) => number;
}

const times = (cost: Cost, n: number): Cost => ({
  neurons: cost.neurons * n,
  microUsd: cost.microUsd * BigInt(n),
});

/** The conversation side for one model: every scenario, `repeat` times. */
export function modelCost(plan: LivePlan, model: string): Cost {
  const turns = plan.scenarios.reduce((sum, scenario) => sum + scenario.turns.length, 0);
  const call = callCost(model, { input: TOKENS.assistantInput, output: TOKENS.assistantOutput });
  const judge = estimateCost(plan.judgeModel, SCENARIO_JUDGE_CHARS);
  return addCost(
    times(call, turns * CALLS_PER_TURN * plan.repeat),
    times(judge, plan.scenarios.length * plan.repeat),
  );
}

/** The judge-bias pairs, judged once per run whatever the models. */
export function biasCost(plan: LivePlan): Cost {
  return plan.pairs
    .map((pair) =>
      addCost(
        estimateCost(plan.judgeModel, plan.chars(pair.original)),
        estimateCost(plan.judgeModel, plan.chars(pair.perturbed)),
      ),
    )
    .reduce(addCost, ZERO_COST);
}

export const liveCost = (plan: LivePlan): Cost =>
  plan.models.map((model) => modelCost(plan, model)).reduce(addCost, biasCost(plan));
