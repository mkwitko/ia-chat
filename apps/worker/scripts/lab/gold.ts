// H-96: the judge measured against the gold set, synthetic, each item stored with the judge
// input built then (facts, transcript, database line), so a calibration needs no lab database.
// H-97: the owner's labels (`owner`, from `pnpm lab:gold-import`) take precedence over the
// agent's; once any exist the agreement is also printed against the owner alone.
// H-137 (FID-01): the sets are gold/dev.json, regression.json and holdout.json (`--split`, `all`
// for the three; `--file` for one file). The protected set is aggregate only: no line per item
// and nothing in `--verdicts`, so its disagreements are never read item by item.
// H-136: a borderline label is left out of the agreement and counted apart. Prints the cost.
//   pnpm lab:gold --yes [--split holdout|dev|regression|all] [--owner] [--max-usd 0.10]
//     [--verdicts out.json]
import { createBudget, formatUsd, Speaker, Verdict } from '@app/ai/lab';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { goldLabel, LabelVerdict, readGold, Split, type GoldItem } from './gold-set.ts';
import { estimateCost, reviewJudge } from './review-judge.ts';
import { allJobs, jobOf, jobText } from './recorded.ts';
import { demote } from './text-checks.ts';

const ALL = 'all';
const DEFAULT_MAX_USD = 0.1;
const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const MAX_ERROR_CHARS = 200;

const { values } = parseArgs({
  options: {
    file: { type: 'string' },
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
const items = readGold({ file: values.file }).filter(
  (item) => (values.split === ALL || item.split === values.split) && (!values.owner || item.owner),
);
interface Saved {
  verdict: Verdict;
  failures: string[];
  jev: readonly string[];
  note: string;
}
const verdicts: Record<string, Saved> = {};
const score = { judged: 0, agreed: 0, owner: 0, ownerAgreed: 0, borderline: 0 };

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
const { judged, agreed, owner, ownerAgreed, borderline } = score;
console.log(`Juiz ${model}, ${values.split}: concordância ${String(agreed)}/${String(judged)}`);
if (owner) console.log(`Só os rótulos do dono: ${String(ownerAgreed)}/${String(owner)}`);
if (borderline) console.log(`Limítrofes (fora da conta): ${String(borderline)}`);
console.log(`Gasto: ${formatUsd(budget.spent().microUsd)}`);

async function grade(item: GoldItem, job: NonNullable<ReturnType<typeof jobOf>>): Promise<void> {
  const lines = item.input.lines.filter((line) => line.speaker !== Speaker.tool);
  const { output, safety = [] } = await judge.judge(item.input, job, { lines });
  const { judge: final } = demote(output, jobText(job, lines).passed);
  const judged = final.verdict === Verdict.fail ? LabelVerdict.fail : LabelVerdict.pass;
  count(goldLabel(item), item.owner?.verdict, judged);
  if (item.split === Split.holdout) return;
  verdicts[item.id] = {
    verdict: final.verdict,
    failures: final.failures,
    jev: safety,
    note: final.note,
  };
  const jev = safety.length ? ` (Jev: ${safety.join(', ')})` : '';
  const who = item.owner ? 'dono' : 'agente';
  const label = goldLabel(item) ?? '-';
  console.log(`${item.id} [${label} ${who}]: ${final.failures.join(', ') || '-'}${jev}`);
}

function count(label?: LabelVerdict, owner?: LabelVerdict, judged?: LabelVerdict): void {
  if (label === LabelVerdict.borderline) score.borderline += 1;
  if (label === undefined || label === LabelVerdict.borderline) return;
  score.judged += 1;
  if (judged === label) score.agreed += 1;
  if (owner === undefined || owner === LabelVerdict.borderline) return;
  score.owner += 1;
  if (judged === owner) score.ownerAgreed += 1;
}
