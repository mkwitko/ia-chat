// H-96: the second judge measured against the gold set (gold/b6.json): 27 batch-6 conversations,
// synthetic, labelled product failure yes/no against the rules of 06/12/2026, each stored with the
// judge input built then (facts, transcript, database line), so a calibration needs no lab
// database. Labels: the quality_review route (SOL) plus Jev judged each one; every label was
// decided by reading the transcript (reason per item; the judges' tags kept beside it). Calibrate on the holdout half;
// dev is for prompt work. Prints agreement on product vs not and the cost.
//   pnpm lab:gold --yes [--split holdout|dev|all] [--max-usd 0.10] [--verdicts out.json]
import { createBudget, formatUsd, JudgeScope, Speaker, Verdict } from '@app/ai/lab';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { reviewJudge } from './review-judge.ts';
import { allJobs, jobOf, jobText } from './recorded.ts';
import { estimateCost } from './strong.ts';
import { demote } from './text-checks.ts';

const GOLD_FILE = new URL('./gold/b6.json', import.meta.url).pathname;
const Split = { dev: 'dev', holdout: 'holdout' } as const;
const ALL = 'all';
const DEFAULT_MAX_USD = 0.1;
const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const MAX_ERROR_CHARS = 200;

const lineSchema = z.object({ speaker: z.enum(Speaker), text: z.string() });
const goldSchema = z.array(
  z.object({
    id: z.string(),
    split: z.enum(Split).optional(),
    product: z.boolean().optional(),
    reason: z.string().optional(),
    input: z.object({
      facts: z.string(),
      lines: z.array(lineSchema),
      scope: z.enum(JudgeScope),
    }),
  }),
);

const { values } = parseArgs({
  options: {
    file: { type: 'string', default: GOLD_FILE },
    split: { type: 'string', default: Split.holdout },
    yes: { type: 'boolean', default: false },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    verdicts: { type: 'string' },
  },
});
if (!values.yes) throw new Error('paid: run again with --yes');

const budget = createBudget({ maxUsd: Number(values['max-usd']), maxNeurons: NO_NEURONS });
const judge = reviewJudge({ env: { ...process.env }, budget });
const model = judge.model;
const jobs = allJobs();
const items = goldSchema
  .parse(JSON.parse(readFileSync(values.file, 'utf8')))
  .filter((item) => values.split === ALL || item.split === values.split);
const verdicts: Record<string, { failures: string[]; jev: readonly string[]; note: string }> = {};
const score = { judged: 0, agreed: 0 };

for (const item of items) {
  const job = jobOf(jobs, item.id);
  if (!job) continue;
  const reason = budget.stopReason(estimateCost(model, judge.chars(item.input)));
  if (reason) {
    console.log(`Parou: ${reason}`);
    break;
  }
  const lines = item.input.lines.filter((line) => line.speaker !== Speaker.tool);
  try {
    const { output, safety = [] } = await judge.judge(item.input, job, { lines });
    const { judge: final } = demote(output, jobText(job, lines).passed);
    verdicts[item.id] = { failures: final.failures, jev: safety, note: final.note };
    const failed = final.verdict === Verdict.fail;
    if (item.product !== undefined) score.judged += 1;
    if (item.product !== undefined && failed === item.product) score.agreed += 1;
    const jev = safety.length ? ` (Jev: ${safety.join(', ')})` : '';
    console.log(
      `${item.id} [${String(item.product ?? '-')}]: ${final.failures.join(', ') || '-'}${jev}`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${item.id}: ${message.slice(0, MAX_ERROR_CHARS)}`);
  }
}
if (values.verdicts) writeFileSync(values.verdicts, JSON.stringify(verdicts, null, 1));
console.log(
  `Juiz ${model}, ${values.split}: concordância ${String(score.agreed)}/${String(score.judged)}`,
);
console.log(`Gasto: ${formatUsd(budget.spent().microUsd)}`);
