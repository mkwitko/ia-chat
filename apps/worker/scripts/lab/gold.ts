// H-96: the judge measured against the gold set (H-98: gold/b8.json by default, b6 by --file),
// first 27 batch-6 conversations,
// synthetic, labelled product failure yes/no against the rules of 06/12/2026, each stored with the
// judge input built then (facts, transcript, database line), so a calibration needs no lab
// database. Agent labels: decided by reading the transcript (reason per item; the judges' tags
// kept beside it). H-97: the owner's labels (`owner`, written by `pnpm lab:gold-import` from the
// labelling page) take precedence; once any exist the agreement is also printed against the owner
// alone. Calibrate on the holdout half; dev is for prompt work. Prints agreement and the cost.
//   pnpm lab:gold --yes [--split holdout|dev|all] [--owner] [--max-usd 0.10] [--verdicts out.json]
import { createBudget, formatUsd, Speaker, Verdict } from '@app/ai/lab';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { GOLD_FILE, goldLabel, readGold, Split, type GoldItem } from './gold-set.ts';
import { estimateCost, reviewJudge } from './review-judge.ts';
import { allJobs, jobOf, jobText } from './recorded.ts';
import { demote } from './text-checks.ts';

const ALL = 'all';
const DEFAULT_MAX_USD = 0.1;
const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const MAX_ERROR_CHARS = 200;

const { values } = parseArgs({
  options: {
    file: { type: 'string', default: GOLD_FILE },
    split: { type: 'string', default: Split.holdout },
    yes: { type: 'boolean', default: false },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    verdicts: { type: 'string' },
    // H-100: only the items the owner labelled (fewer paid calls when tuning on his criteria).
    owner: { type: 'boolean', default: false },
  },
});
if (!values.yes) throw new Error('paid: run again with --yes');

const budget = createBudget({ maxUsd: Number(values['max-usd']), maxNeurons: NO_NEURONS });
const judge = reviewJudge({ env: { ...process.env }, budget });
const model = judge.model;
const jobs = allJobs();
const items = readGold(values.file).filter(
  (item) => (values.split === ALL || item.split === values.split) && (!values.owner || item.owner),
);
const verdicts: Record<string, { failures: string[]; jev: readonly string[]; note: string }> = {};
const score = { judged: 0, agreed: 0, owner: 0, ownerAgreed: 0 };

for (const item of items) {
  const job = jobOf(jobs, item.id);
  if (!job) continue;
  const reason = budget.stopReason(estimateCost(model, judge.chars(item.input)));
  if (reason) {
    console.log(`Parou: ${reason}`);
    break;
  }
  try {
    await grade(item, job);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${item.id}: ${message.slice(0, MAX_ERROR_CHARS)}`);
  }
}
if (values.verdicts) writeFileSync(values.verdicts, JSON.stringify(verdicts, null, 1));
const { judged, agreed, owner, ownerAgreed } = score;
console.log(`Juiz ${model}, ${values.split}: concordância ${String(agreed)}/${String(judged)}`);
if (owner) console.log(`Só os rótulos do dono: ${String(ownerAgreed)}/${String(owner)}`);
console.log(`Gasto: ${formatUsd(budget.spent().microUsd)}`);

async function grade(item: GoldItem, job: NonNullable<ReturnType<typeof jobOf>>): Promise<void> {
  const lines = item.input.lines.filter((line) => line.speaker !== Speaker.tool);
  const { output, safety = [] } = await judge.judge(item.input, job, { lines });
  const { judge: final } = demote(output, jobText(job, lines).passed);
  verdicts[item.id] = { failures: final.failures, jev: safety, note: final.note };
  const failed = final.verdict === Verdict.fail;
  const label = goldLabel(item);
  if (label !== undefined) score.judged += 1;
  if (label !== undefined && failed === label) score.agreed += 1;
  if (item.owner) score.owner += 1;
  if (failed === item.owner?.product) score.ownerAgreed += 1;
  const jev = safety.length ? ` (Jev: ${safety.join(', ')})` : '';
  const who = item.owner ? 'dono' : 'agente';
  console.log(
    `${item.id} [${String(label ?? '-')} ${who}]: ${final.failures.join(', ') || '-'}${jev}`,
  );
}
