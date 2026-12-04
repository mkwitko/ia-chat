import { PRICE_TABLE } from '../src/prices.ts';
import { costMicroUsd, priceFor } from '../src/pricing.ts';
import type { ChatUsage } from './chat.ts';
import { isGeminiFree, isWorkersAi } from './chat.ts';
import { MICRO_PER_USD } from './spend-guard.ts';

// H-72: what a calibration or simulation will cost before it runs. Workers AI bills Neurons
// (free up to 10,000 a day, reset at 00:00 UTC); gateway models bill dollars (PRICE_TABLE).

export const FREE_NEURONS_PER_DAY = 10_000;
export const DEFAULT_JUDGE = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const DEFAULT_PATIENT = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const TOKENS_PER_PRICE_UNIT = 1_000_000;

/** Neurons per million tokens (Workers AI pricing page, 02/12/2026). Add a row for a new model. */
export const NEURON_PRICES: Readonly<Record<string, { input: number; output: number }>> = {
  [DEFAULT_JUDGE]: { input: 26_668, output: 204_805 },
  [DEFAULT_PATIENT]: { input: 4_119, output: 34_868 },
};

export interface Cost {
  neurons: number;
  microUsd: bigint;
}

export const ZERO_COST: Cost = { neurons: 0, microUsd: 0n };

/**
 * H-72 second judge: Gemini API free tier. Google publishes no free-tier requests per day for the
 * Flash models (aistudio.google.com/docs/rate-limits, 04/12/2026: per project, shown in AI
 * Studio), so this stays a conservative guess; the lab's --max-gemini-requests overrides it.
 */
export const DEFAULT_SECOND_JUDGE = '@gemini/gemini-2.5-flash';
export const GEMINI_FREE_REQUESTS_PER_DAY = 250;

export function callCost(model: string, usage: ChatUsage, at = new Date()): Cost {
  if (isGeminiFree(model)) return ZERO_COST;
  if (isWorkersAi(model)) {
    const price = NEURON_PRICES[model];
    if (!price) throw new Error(`no Neuron price for ${model}; add it to NEURON_PRICES`);
    const neurons =
      (usage.input * price.input + usage.output * price.output) / TOKENS_PER_PRICE_UNIT;
    return { neurons: Math.ceil(neurons), microUsd: 0n };
  }
  const price = priceFor(PRICE_TABLE, model, at);
  const tokens = { noCacheInput: usage.input, cacheRead: 0, cacheWrite: 0, output: usage.output };
  return { neurons: 0, microUsd: costMicroUsd(price, tokens) };
}

export function addCost(a: Cost, b: Cost): Cost {
  return { neurons: a.neurons + b.neurons, microUsd: a.microUsd + b.microUsd };
}

/** A role in the run: how many calls, with how many tokens each (a planning guess). */
export interface Projection {
  role: string;
  model: string;
  calls: number;
  inputPerCall: number;
  outputPerCall: number;
}

export function projectedCost(projection: Projection): Cost {
  const { model, calls, inputPerCall, outputPerCall } = projection;
  return callCost(model, { input: calls * inputPerCall, output: calls * outputPerCall });
}

const USD_DIGITS = 4;

export function formatUsd(microUsd: bigint): string {
  return `US$ ${(Number(microUsd) / MICRO_PER_USD).toFixed(USD_DIGITS)}`;
}

/** Days of free allocation the Neurons take (each day resets at 00:00 UTC). */
export function freeDays(neurons: number): number {
  return Math.ceil(neurons / FREE_NEURONS_PER_DAY);
}

/** How many items (cases, conversations) of this Neuron cost fit in one free day. */
export function perDayLine(perItemNeurons: number, unit: string): string {
  if (!perItemNeurons) return `Sem Neurons por ${unit}: nada da cota grátis é usado.`;
  const fit = Math.floor(FREE_NEURONS_PER_DAY / perItemNeurons);
  return `Cabem ${String(fit)} ${unit}(s) por dia na cota grátis (${String(perItemNeurons)} Neurons cada).`;
}

function amountText(projection: Projection, cost: Cost): string {
  if (isWorkersAi(projection.model)) return `${String(cost.neurons)} Neurons`;
  if (!isGeminiFree(projection.model)) return formatUsd(cost.microUsd);
  const days = Math.ceil(projection.calls / GEMINI_FREE_REQUESTS_PER_DAY);
  return `grátis, ${String(days)} dia(s) de ~${String(GEMINI_FREE_REQUESTS_PER_DAY)} pedidos/dia`;
}

/** The estimate as lines for the terminal: each role, then the totals. */
export function estimateLines(projections: readonly Projection[]): string[] {
  const lines = projections.map((projection) => {
    const cost = projectedCost(projection);
    const amount = amountText(projection, cost);
    const tokens = `${String(projection.calls)} chamadas × ${String(projection.inputPerCall)} entrada + ${String(projection.outputPerCall)} saída`;
    return `  ${projection.role} (${projection.model}): ${tokens} = ${amount}`;
  });
  const total = projections.map(projectedCost).reduce(addCost, ZERO_COST);
  const days = freeDays(total.neurons);
  lines.push(
    `Total: ${String(total.neurons)} Neurons (${String(days)} dia(s) da cota grátis de ${String(FREE_NEURONS_PER_DAY)}/dia) + ${formatUsd(total.microUsd)} no gateway`,
  );
  return lines;
}
