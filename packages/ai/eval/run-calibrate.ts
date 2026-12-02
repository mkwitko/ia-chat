// H-72: runs the judge on the owner's labeled golden set and reports agreement.
//   pnpm eval:calibrate                       prints the estimate and the report so far; calls nothing
//   pnpm eval:calibrate --estimate 100        estimate for 100 cases, nothing else
//   pnpm eval:calibrate --yes                 calls the judge (Workers AI by default: Neurons, free tier)
//   pnpm eval:calibrate --golden eval/data/golden.example.json --judge openai/gpt-6.2-sol --yes
// Resumable: cases already graded by this judge model in --out are skipped.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { aiEnvSchema } from '../src/env.ts';
import { gatewayModelResolver } from '../src/providers.ts';
import { createBudget, DEFAULT_MAX_NEURONS } from './budget.ts';
import {
  calibrationProjection,
  calibrationRecordSchema,
  calibrationReport,
  caseLines,
  pending,
  reportLines,
  toExamples,
} from './calibrate.ts';
import { chatFor } from './chat.ts';
import { DEFAULT_JUDGE, estimateLines, formatUsd, perDayLine, projectedCost } from './cost.ts';
import { labeledOnly, readGolden } from './golden.ts';
import { appendRecord, readRecords } from './jsonl.ts';
import { mapPool } from './pool.ts';
import { judgeLines, JudgeScope, readExamples } from './verdict-judge.ts';

const CONCURRENCY = 4;
const DEFAULT_MAX_USD = 1;
const JSON_INDENT = 2;
const data = (name: string) => new URL(`./data/${name}`, import.meta.url).pathname;

const { values } = parseArgs({
  options: {
    golden: { type: 'string', default: data('golden.local.json') },
    judge: { type: 'string', default: DEFAULT_JUDGE },
    out: { type: 'string', default: data('calibration.local.jsonl') },
    'examples-out': { type: 'string', default: data('judge-examples.candidates.local.json') },
    'max-neurons': { type: 'string', default: String(DEFAULT_MAX_NEURONS) },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    /** Only print the estimate for this many cases (planning); calls nothing. */
    estimate: { type: 'string' },
    yes: { type: 'boolean', default: false },
  },
});

const model = values.judge;
const cases = labeledOnly(readGolden(values.golden));
const records = () => readRecords(values.out, calibrationRecordSchema);
const todo = pending(cases, records(), model);

console.log(
  `${String(cases.length)} casos rotulados; ${String(todo.length)} ainda sem nota de ${model}.`,
);
console.log('Estimativa:');
const planned = values.estimate === undefined ? todo.length : Number(values.estimate);
for (const line of estimateLines([calibrationProjection(planned, model)])) console.log(line);
console.log(perDayLine(projectedCost(calibrationProjection(1, model)).neurons, 'caso'));

if (values.estimate !== undefined) process.exit(0);
if (values.yes && todo.length) await grade();
else if (todo.length) console.log('Nada foi chamado. Rode de novo com --yes para chamar o juiz.');

const result = calibrationReport(cases, records(), model);
for (const line of reportLines(result)) console.log(line);
if (result.disagreements.length) {
  const examples = toExamples(cases, result.disagreements);
  writeFileSync(values['examples-out'], JSON.stringify(examples, null, JSON_INDENT) + '\n');
  console.log(
    `Candidatos a exemplo (revise e reescreva com dados fictícios): ${values['examples-out']}`,
  );
}

async function grade(): Promise<void> {
  const budget = createBudget({
    maxNeurons: Number(values['max-neurons']),
    maxUsd: Number(values['max-usd']),
  });
  const resolver = () => gatewayModelResolver(aiEnvSchema.parse(process.env));
  const chat = budget.metered(model, chatFor(model, { env: process.env, resolver }));
  const examples = readExamples();
  const perCase = projectedCost(calibrationProjection(1, model));
  const halt: { reason: string | null } = { reason: null };
  let errors = 0;
  await mapPool(todo, CONCURRENCY, async (item) => {
    halt.reason ??= budget.stopReason(perCase);
    if (halt.reason) return;
    try {
      const input = { facts: item.facts, lines: caseLines(item), scope: JudgeScope.lastReply };
      const output = await judgeLines(chat, input, examples);
      appendRecord(values.out, { id: item.id, model, ...output });
    } catch (error) {
      errors += 1;
      console.log(`erro em ${item.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  const spent = budget.spent();
  console.log(
    `Gasto: ${String(spent.neurons)} Neurons + ${formatUsd(spent.microUsd)}; ${String(errors)} erro(s).`,
  );
  if (halt.reason) console.log(`Parou: ${halt.reason}`);
}
