import { addCost, callCost, FREE_NEURONS_PER_DAY, ZERO_COST, type Cost } from './cost.ts';
import { MICRO_PER_USD } from './spend-guard.ts';
import type { Chat } from './chat.ts';

// H-72: a run stops before the next item would pass the Neuron or dollar ceiling. What was done
// stays in the output file, so the next run (the next day, for Neurons) picks up from there.

export const DEFAULT_MAX_NEURONS = FREE_NEURONS_PER_DAY;
const CENTS_DIGITS = 2;

export interface Ceiling {
  maxNeurons: number;
  maxUsd: number;
  /** Dollars spent outside this budget (the assistant's calls through the gateway store). */
  otherMicroUsd?: () => bigint;
}

export function createBudget(ceiling: Ceiling) {
  let spent: Cost = ZERO_COST;
  const maxMicroUsd = BigInt(Math.round(ceiling.maxUsd * MICRO_PER_USD));
  const usd = () => spent.microUsd + (ceiling.otherMicroUsd?.() ?? ZERO_COST.microUsd);
  return {
    spent: (): Cost => ({ neurons: spent.neurons, microUsd: usd() }),
    record(cost: Cost): void {
      spent = addCost(spent, cost);
    },
    /** Why the next item, expected to cost `next`, must not run; null to go on. */
    stopReason(next: Cost): string | null {
      if (spent.neurons + next.neurons > ceiling.maxNeurons)
        return `teto de ${String(ceiling.maxNeurons)} Neurons (gastos ${String(spent.neurons)}); rode de novo depois das 00:00 UTC para continuar`;
      if (usd() + next.microUsd > maxMicroUsd)
        return `teto de US$ ${ceiling.maxUsd.toFixed(CENTS_DIGITS)} atingido`;
      return null;
    },
    /** The same chat, with each call's cost recorded. */
    metered(model: string, chat: Chat): Chat {
      return async (request) => {
        const reply = await chat(request);
        spent = addCost(spent, callCost(model, reply.usage));
        return reply;
      };
    },
  };
}

export type Budget = ReturnType<typeof createBudget>;
