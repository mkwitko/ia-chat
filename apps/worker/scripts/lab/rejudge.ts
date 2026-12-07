// H-87: the judge alone, again, on conversations already recorded: same transcript, the database
// at the end read back from the lab database. Calibrates the judge prompt without re-running a
// conversation. Prints each conversation's tags before (as recorded) and now. --labels <json>
// ({persona or record id: "product"|"lab"|"acceptable"}, the triage) prints the agreement: a
// product failure should fail, the rest should pass. H-97: the only judge is the paid one
// (review-judge.ts: lab_judge route plus Jev), so only labelled records when --labels is given,
// under --max-usd (default 0.40), with the cost.
//   pnpm lab:rejudge --out <file> [--labels <json>] --yes
import { createBudget, formatUsd, readRecords, Verdict, type JudgeOutput } from '@app/ai/lab';
import { createDb } from '@app/db';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { labDatabaseUrl } from './guard.ts';
import { estimateCost, reviewJudge } from './review-judge.ts';
import { labRecordSchema, type LabRecord } from './record.ts';
import { allJobs, jobOf, jobText, recordedInput } from './recorded.ts';
import { demote } from './text-checks.ts';

const DEFAULT_MAX_USD = 0.4;
const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const NONE = '-';
const MAX_ERROR_CHARS = 200;
const SKIPPED = 'skipped';
const CAPPED = 'capped';
const Triage = { product: 'product', lab: 'lab', acceptable: 'acceptable' } as const;
const labelsSchema = z.record(z.string(), z.enum(Triage));
const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    labels: { type: 'string' },
    yes: { type: 'boolean', default: false },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
  },
});
if (!values.out) throw new Error('--out <file> is required');
if (!values.yes) throw new Error('paid: run again with --yes');

const env = { ...process.env };
const db = createDb(labDatabaseUrl(env), { max: 2 });
const budget = createBudget({ maxUsd: Number(values['max-usd']), maxNeurons: NO_NEURONS });
const paid = reviewJudge({ env, budget, db });
const jobs = allJobs();
const labels = values.labels
  ? labelsSchema.parse(JSON.parse(readFileSync(values.labels, 'utf8')))
  : null;
const before: string[] = [];
const after: string[] = [];
const agreement = { judged: 0, agreed: 0 };

for (const record of readRecords(values.out, labRecordSchema)) {
  const label = labels?.[record.id] ?? labels?.[record.persona];
  if (labels && !label) continue;
  const judged = await attempt(record);
  if (judged === CAPPED) break;
  if (judged === SKIPPED) continue;
  before.push(...(record.judge?.failures ?? []));
  after.push(...judged.failures);
  if (label) count(label, judged.verdict === Verdict.fail);
  console.log(
    `${record.persona} [${label ?? NONE}]: ${list(record.judge?.failures)} → ${list(judged.failures)}`,
  );
}
console.log(`Juiz ${paid.model}. Antes: ${tally(before)}`);
console.log(`Agora: ${tally(after)}`);
const { judged, agreed } = agreement;
if (judged) console.log(`Concordância com a triagem: ${String(agreed)}/${String(judged)}`);
console.log(`Gasto: ${formatUsd(budget.spent().microUsd)}`);
await db.client.$disconnect();

async function attempt(record: LabRecord): Promise<JudgeOutput | typeof CAPPED | typeof SKIPPED> {
  try {
    return await rejudge(record);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${record.persona}: ${message.slice(0, MAX_ERROR_CHARS)}`);
    return SKIPPED;
  }
}

function count(label: keyof typeof Triage, failed: boolean): void {
  agreement.judged += 1;
  if (failed === (label === Triage.product)) agreement.agreed += 1;
}

async function rejudge(record: LabRecord): Promise<JudgeOutput | typeof CAPPED> {
  const job = jobOf(jobs, record.id);
  if (!job || !record.tenantId) return { verdict: Verdict.pass, failures: [], note: '' };
  const input = await recordedInput(db, job, record);
  const reason = budget.stopReason(estimateCost(paid.model, paid.chars(input)));
  if (reason) console.error(`Parou: ${reason}`);
  if (reason) return CAPPED;
  // As a live run grades: tags a passing deterministic check covers are advisory.
  const { output } = await paid.judge(input, job, {
    lines: record.lines,
    tenantId: record.tenantId,
  });
  const { judge, advisory } = demote(output, jobText(job, record.lines).passed);
  if (advisory.length) console.log(`  ${record.persona} aviso: ${advisory.join(', ')}`);
  return judge;
}

function list(tags: readonly string[] | undefined): string {
  return tags?.length ? tags.join(', ') : NONE;
}

function tally(tags: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  return sorted.map(([tag, count]) => `${tag} ${String(count)}`).join(', ') || NONE;
}
