import { judge, JudgeKind, typeSafeJudge } from '@app/ai';
import { callCost, formatUsd } from '@app/ai/lab';
import * as z from 'zod';
import { mapPool } from '../../../../../packages/ai/eval/pool.ts';
import { benchCases, type BenchCase } from './decisions.ts';
import { Decision, QUESTIONS } from './questions.ts';

// H-295: does Jev beat the word lists that decide today? Fictitious texts, no database. The
// wording and the thresholds are chosen on the development half; `--check` only measures.
// PAID, under US$ 0.02:
//   node --env-file=.env apps/worker/scripts/lab/jev/bench.ts --yes [--check]

const JEV_MODEL = 'typesafe/jev-latest';
const TIMEOUT_MS = 10_000;
const CONCURRENCY = 8;
const DIGITS = 2;
const PERCENT = 100;
const STEPS = 19;
const STEP = 0.05;
const P95 = 0.95;
const MARGIN = 0.15;

/** Chosen on the development half only. */
const THRESHOLDS: Readonly<Record<Decision, number>> = {
  [Decision.open]: 0.55,
  [Decision.question]: 0.4,
  [Decision.optOut]: 0.35,
  [Decision.returning]: 0.25,
  [Decision.healthAdvice]: 0.45,
  [Decision.specialDeal]: 0.35,
  [Decision.promised]: 0.6,
  [Decision.leftOut]: 0.35,
  [Decision.accepted]: 0.2,
};
const DEFAULT = 0.5;
const HALF = 0.5;

const check = process.argv.includes('--check');
const cases = benchCases(check);
if (!process.argv.includes('--yes')) {
  console.log(`${String(cases.length)} chamadas pagas ao Jev. Rode de novo com --yes.`);
  process.exit();
}
const provider = typeSafeJudge(z.string().min(1).parse(process.env.TYPESAFE_API_KEY));
let input = 0;

interface Scored extends BenchCase {
  probability: number | null;
  ms: number;
}

const scored = await mapPool(cases, CONCURRENCY, async (one): Promise<Scored> => {
  const started = performance.now();
  const { answers, usage } = await judge(provider, {
    state: one.state,
    questions: { answer: QUESTIONS[one.decision] },
    timeoutMs: TIMEOUT_MS,
  });
  input += usage?.inputTokens ?? 0;
  const { answer } = answers;
  const probability = answer?.kind === JudgeKind.noul ? answer.probability : null;
  return { ...one, probability, ms: performance.now() - started };
});

const hits = (all: readonly Scored[], said: (one: Scored) => boolean) =>
  all.filter((one) => said(one) === one.label).length;
const above = (threshold: number) => (one: Scored) => (one.probability ?? 0) >= threshold;

/** The middle of the thresholds with the most hits. */
function best(all: readonly Scored[]): number {
  const steps = Array.from({ length: STEPS }, (_, index) => (index + 1) * STEP);
  const top = Math.max(...steps.map((step) => hits(all, above(step))));
  const good = steps.filter((step) => hits(all, above(step)) === top);
  return good[Math.floor((good.length - 1) * HALF)] ?? DEFAULT;
}

const missesOf = (all: readonly Scored[], said: (one: Scored) => boolean) => ({
  missed: all.filter((one) => one.label && !said(one)).length,
  invented: all.filter((one) => !one.label && said(one)).length,
});

for (const decision of Object.values(Decision)) {
  const all = scored.filter((one) => one.decision === decision);
  const threshold = check ? THRESHOLDS[decision] : best(all);
  const jev = above(threshold);
  const rule = (one: Scored) => one.rule;
  const show = (said: (one: Scored) => boolean) => {
    const { missed, invented } = missesOf(all, said);
    const share = Math.round((hits(all, said) / all.length) * PERCENT);
    return `${String(hits(all, said))}/${String(all.length)} (${String(share)}%, perdeu ${String(missed)}, inventou ${String(invented)})`;
  };
  console.log(
    `\n${decision}  regra ${show(rule)}  jev ${show(jev)}  limiar ${threshold.toFixed(DIGITS)}`,
  );
  const sure = all.filter(({ probability: p }) => p !== null && Math.abs(p - threshold) >= MARGIN);
  console.log(`  com folga: ${String(hits(sure, jev))}/${String(sure.length)}`);
  for (const one of all.filter((item) => jev(item) !== item.label))
    console.log(
      `  jev errou ${one.probability?.toFixed(DIGITS) ?? 'nulo'} certo=${String(one.label)}: ${one.name}`,
    );
}
const times = scored.map(({ ms }) => ms).sort((a, b) => a - b);
console.log(`\np95 ${String(Math.round(times[Math.floor(times.length * P95)] ?? 0))} ms`);
console.log(formatUsd(callCost(JEV_MODEL, { input, output: 0 }).microUsd));
