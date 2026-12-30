import { judge, JUDGE_THRESHOLDS, JudgeKind, JudgeQuestionId, typeSafeJudge } from '@app/ai';
import * as z from 'zod';
import { mapPool } from '../../../../../packages/ai/eval/pool.ts';
import { pendingState } from './decisions.ts';
import { PENDING_DEV, PENDING_CHECK } from './fixtures/pending-cases.ts';
import { PENDING_PROOF } from './fixtures/pending-proof.ts';
import { Decision, QUESTIONS } from './questions.ts';

// H-295: is anything still open after the booking? One question; whether the text the model wants
// to register was really asked (`duvida_real`) added nothing on the 44 settled cases.
//   node --env-file=.env apps/worker/scripts/lab/jev/pending.ts [--proof]

const TIMEOUT_MS = 10_000;
const CONCURRENCY = 8;
const OPEN_FROM = JUDGE_THRESHOLDS[JudgeQuestionId.openRequest];
const DIGITS = 2;

const proof = process.argv.includes('--proof');
const cases = proof ? PENDING_PROOF : [...PENDING_DEV, ...PENDING_CHECK];
const provider = typeSafeJudge(z.string().min(1).parse(process.env.TYPESAFE_API_KEY));
const questions = { open: QUESTIONS[Decision.open] };

const lines = await mapPool(cases, CONCURRENCY, async (one) => {
  const state = pendingState(one);
  const { answers } = await judge(provider, { state, questions, timeoutMs: TIMEOUT_MS });
  // No answer: today's rule decides in production; here it counts as open.
  const open = answers.open?.kind === JudgeKind.noul ? answers.open.probability : 1;
  return { one, open, kept: open >= OPEN_FROM };
});
for (const { one, open, kept } of lines)
  console.log(
    `${kept === one.open ? 'ok  ' : 'ERRO'} ${one.open ? 'aberto ' : 'fechado'} ${open.toFixed(DIGITS)} ${one.name}`,
  );
const lost = lines.filter(({ one, kept }) => one.open && !kept).length;
const extra = lines.filter(({ one, kept }) => !one.open && kept).length;
console.log(`${String(lines.length)} casos: perdeu ${String(lost)}, aviso à toa ${String(extra)}`);
