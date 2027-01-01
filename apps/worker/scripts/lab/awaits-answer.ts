import { judge, JudgeKind, typeSafeJudge } from '@app/ai';
import { callCost, formatUsd } from '@app/ai/lab';
import * as z from 'zod';
import { AWAITS_QUESTIONS, awaitsState, isAwaiting } from '../../src/agent/awaits-answer.ts';
import { DEV, HOLDOUT, linesOf } from './awaits-cases.ts';

// H-307: does Jev tell a waiting question from a comment? PAID, under US$ 0.01, no database:
//   node --env-file=.env apps/worker/scripts/lab/awaits-answer.ts --yes [--holdout]

const JEV_MODEL = 'typesafe/jev-latest';
const TIMEOUT_MS = 10_000;
const DIGITS = 2;

const cases = process.argv.includes('--holdout') ? HOLDOUT : DEV;
if (!process.argv.includes('--yes')) {
  console.log(`${String(cases.length)} chamadas pagas ao Jev. Rode de novo com --yes.`);
  process.exit();
}
const provider = typeSafeJudge(z.string().min(1).parse(process.env.TYPESAFE_API_KEY));
let input = 0;
let wrong = 0;
for (const one of cases) {
  const { answers, usage } = await judge(provider, {
    state: awaitsState(linesOf(one)),
    questions: AWAITS_QUESTIONS,
    timeoutMs: TIMEOUT_MS,
  });
  input += usage?.inputTokens ?? 0;
  const right = isAwaiting(answers) === one.awaits;
  if (!right) wrong += 1;
  const { awaits } = answers;
  const score = awaits?.kind === JudgeKind.noul ? awaits.probability.toFixed(DIGITS) : 'nulo';
  const kind = one.awaits ? 'responde' : 'quieto  ';
  console.log(`${right ? 'ok  ' : 'ERRO'} ${score} ${kind} ${one.said.at(-1)?.[1] ?? ''}`);
}
console.log(`${String(cases.length - wrong)}/${String(cases.length)} certos`);
console.log(formatUsd(callCost(JEV_MODEL, { input, output: 0 }).microUsd));
