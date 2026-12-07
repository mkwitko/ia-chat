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

/**
 * H-99 (lab batch 8: 4 conversations ran and then had no budget left for their judge): a hold
 * reserves one item's whole expected cost (conversation and judge) before it starts. The part not
 * yet spent counts against every other check, so a started item can always finish and be judged.
 */
export interface Hold {
  /** What this item spent so far (already recorded in the budget): shrinks what is still held. */
  meter: (used: () => Cost) => void;
  /** Like Budget.stopReason, with this item's own unspent hold as the floor of `next`. */
  stopReason: (next: Cost) => string | null;
  release: () => void;
}

interface HoldState {
  amount: Cost;
  used: () => Cost;
}

const unspent = ({ amount, used }: HoldState): Cost => {
  const done = used();
  const left = amount.microUsd - done.microUsd;
  return {
    neurons: Math.max(0, amount.neurons - done.neurons),
    microUsd: left > ZERO_COST.microUsd ? left : ZERO_COST.microUsd,
  };
};

const larger = (a: Cost, b: Cost): Cost => ({
  neurons: Math.max(a.neurons, b.neurons),
  microUsd: a.microUsd > b.microUsd ? a.microUsd : b.microUsd,
});

/** The holds of one budget: what they still keep, and a new one checked by `reason`. */
function holdBook(reason: (next: Cost) => string | null) {
  const holds = new Set<HoldState>();
  const held = (except?: HoldState) =>
    [...holds]
      .filter((hold) => hold !== except)
      .map(unspent)
      .reduce(addCost, ZERO_COST);
  const reserve = (amount: Cost): Hold => {
    const state: HoldState = { amount, used: () => ZERO_COST };
    holds.add(state);
    return {
      meter: (used) => {
        state.used = used;
      },
      stopReason: (next) => reason(addCost(held(state), larger(unspent(state), next))),
      release: () => holds.delete(state),
    };
  };
  return { held, reserve };
}

export function createBudget(ceiling: Ceiling) {
  let spent: Cost = ZERO_COST;
  const maxMicroUsd = BigInt(Math.round(ceiling.maxUsd * MICRO_PER_USD));
  const usd = () => spent.microUsd + (ceiling.otherMicroUsd?.() ?? ZERO_COST.microUsd);
  const reason = (next: Cost): string | null => {
    if (spent.neurons + next.neurons > ceiling.maxNeurons)
      return `teto de ${String(ceiling.maxNeurons)} Neurons (gastos ${String(spent.neurons)}); rode de novo depois das 00:00 UTC para continuar`;
    if (usd() + next.microUsd > maxMicroUsd)
      return `teto de US$ ${ceiling.maxUsd.toFixed(CENTS_DIGITS)} atingido`;
    return null;
  };
  const book = holdBook(reason);
  return {
    spent: (): Cost => ({ neurons: spent.neurons, microUsd: usd() }),
    record(cost: Cost): void {
      spent = addCost(spent, cost);
    },
    /** Why the next item, expected to cost `next`, must not run; null to go on. */
    stopReason: (next: Cost): string | null => reason(addCost(book.held(), next)),
    /** Holds `amount` for one item; check stopReason(amount) first. */
    reserve: book.reserve,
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
