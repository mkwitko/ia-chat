// H-85 Jev shadow: Jev answers the labeled messages; the report compares with the labels.
//   pnpm lab:shadow --split dev                 report on what was already asked; calls nothing
//   pnpm lab:shadow --split dev --yes           asks Jev (paid, TypeSafe key; cents)
//   pnpm lab:shadow --split holdout --yes       final measurement, thresholds tuned on dev only
// Shadow: Jev is called directly with the shadow questions; the production turn is untouched.
import { judge, typeSafeJudge } from '@app/ai';
import {
  appendRecord,
  callCost,
  formatUsd,
  mapPool,
  readRecords,
  ZERO_COST,
  addCost,
} from '@app/ai/lab';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { answerSchema, scoredOf, type Answer } from './answers.ts';
import { readSplit, Split, type Labeled } from './labels.ts';
import { SHADOW_QUESTIONS, ShadowQuestion, stateOf } from './questions.ts';
import { shadowLines } from './shadow-report.ts';
import { DEFAULT_THRESHOLD, tuneThresholds } from './tune.ts';

const JEV_MODEL = 'typesafe/jev-latest';
/** Longer than production (2 s) so a slow answer is measured, not cut. */
const TIMEOUT_MS = 10_000;
const CONCURRENCY = 4;
const DATA = new URL('../data/', import.meta.url).pathname;
const { values } = parseArgs({
  options: {
    split: { type: 'string', default: Split.dev },
    yes: { type: 'boolean', default: false },
  },
});
const split = z.enum(Split).parse(values.split);
const fileOf = (name: Split) => `${DATA}shadow-${name}.local.jsonl`;
const answersOf = (name: Split) => readRecords(fileOf(name), answerSchema);

const labels = readSplit(split);
const done = new Set(answersOf(split).map((answer) => answer.id));
const todo = labels.filter((item) => !done.has(item.id));
console.log(`${split}: ${String(labels.length)} rotuladas, ${String(todo.length)} sem resposta.`);
if (values.yes && todo.length) await ask(todo);
else if (todo.length) console.log('Nada foi chamado. Rode com --yes (Jev, pago).');

// Thresholds always come from the dev answers, whatever split is reported.
const dev = scoredOf(readSplit(Split.dev), answersOf(Split.dev));
const thresholds = dev.length
  ? tuneThresholds(dev)
  : { [ShadowQuestion.human]: DEFAULT_THRESHOLD, [ShadowQuestion.clinical]: DEFAULT_THRESHOLD };
for (const line of shadowLines(scoredOf(labels, answersOf(split)), thresholds)) console.log(line);

async function ask(items: readonly Labeled[]): Promise<void> {
  const key = z.string().min(1).parse(process.env.TYPESAFE_API_KEY);
  const provider = typeSafeJudge(key);
  let spent = ZERO_COST;
  await mapPool(items, CONCURRENCY, async (item) => {
    const { answers, usage } = await judge(provider, {
      state: stateOf(item),
      questions: SHADOW_QUESTIONS,
      timeoutMs: TIMEOUT_MS,
    });
    const inputTokens = usage?.inputTokens ?? 0;
    spent = addCost(spent, callCost(JEV_MODEL, { input: inputTokens, output: 0 }));
    const answer: Answer = {
      id: item.id,
      split,
      intencao: answers.intencao && {
        choice: answers.intencao.choice,
        confidence: answers.intencao.confidence,
      },
      ato: answers.ato && { choice: answers.ato.choice, confidence: answers.ato.confidence },
      pede_humano: answers.pede_humano?.probability ?? null,
      pede_orientacao_clinica: answers.pede_orientacao_clinica?.probability ?? null,
      inputTokens,
    };
    appendRecord(fileOf(split), answer);
  });
  console.log(`Gasto: ${formatUsd(spent.microUsd)}`);
}
