import { judge, JudgeKind, typeSafeJudge } from '@app/ai';
import { callCost, formatUsd } from '@app/ai/lab';
import * as z from 'zod';
import { isOutside, OUTSIDE_QUESTIONS, outsideState } from '../../src/agent/looks-personal.ts';
import { DEV, HOLDOUT, linesOf, type OutsideCase } from './personal-cases.ts';

// H-270: does Jev tell a friend or a robot from someone who wants the clinic? Taking a patient
// for a friend is the costly mistake. Fictitious conversations, no database. PAID, under US$ 0.01:
//   node --env-file=.env apps/worker/scripts/lab/looks-personal.ts --yes [--holdout]

const SPECIALTY = 'Quiropraxia e acupuntura';
const JEV_MODEL = 'typesafe/jev-latest';
const TIMEOUT_MS = 10_000;
const DIGITS = 2;

const holdout = process.argv.includes('--holdout');
const cases = holdout ? HOLDOUT : DEV;
if (!process.argv.includes('--yes')) {
  console.log(`${String(cases.length)} chamadas pagas ao Jev. Rode de novo com --yes.`);
  process.exit();
}
const provider = typeSafeJudge(z.string().min(1).parse(process.env.TYPESAFE_API_KEY));
let input = 0;

async function ask(one: OutsideCase) {
  const started = performance.now();
  const { answers, usage } = await judge(provider, {
    state: outsideState(linesOf(one), SPECIALTY),
    questions: OUTSIDE_QUESTIONS,
    timeoutMs: TIMEOUT_MS,
  });
  input += usage?.inputTokens ?? 0;
  return { one, answers, ms: performance.now() - started };
}

type Answer = Awaited<ReturnType<typeof ask>>['answers']['outside'];
const shown = (answer: Answer) =>
  answer?.kind === JudgeKind.noul ? answer.probability.toFixed(DIGITS) : 'nulo';

let wrong = 0;
for (const { one, answers, ms } of await Promise.all(cases.map(ask))) {
  const right = isOutside(answers) === one.outside;
  if (!right) wrong += 1;
  const scores = `${shown(answers.outside)} ${shown(answers.professionalIsClient)}`;
  const kind = one.outside ? 'fora       ' : 'consultório';
  console.log(
    `${right ? 'ok  ' : 'ERRO'} ${scores} ${kind} ${String(Math.round(ms))}ms ${one.name}`,
  );
}
console.log(`${String(cases.length - wrong)}/${String(cases.length)} certos`);
console.log(formatUsd(callCost(JEV_MODEL, { input, output: 0 }).microUsd));
