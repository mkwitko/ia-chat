// H-96: the paid second-opinion judge over today's results files (lab-daily.yml runs it after the
// tracks): every conversation the free judge failed is judged again by STRONG_JUDGE through the
// Vercel AI Gateway; with --authoritative its answer becomes the verdict, without it the answer is
// only recorded (shadow, the default until a model passes calibration). Records are rewritten.
// --max-strong-usd (default 0.05) is a hard daily cap: past it the re-judging stops, the rest
// keep the free verdict as unconfirmed, and the exit code stays 0.
//   pnpm lab:second-opinion --yes [--authoritative] [--files a.jsonl,b.jsonl] [--model provider/model]
import { createBudget, formatUsd, readRecords } from '@app/ai/lab';
import { createDb } from '@app/db';
import { existsSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { LabProfile } from './cell.ts';
import { labDatabaseUrl } from './guard.ts';
import { paidJudge } from './paid-judge.ts';
import { Collection, outFile } from './plan.ts';
import { labRecordSchema, type LabRecord } from './record.ts';
import { allJobs, jobOf, jobText, recordedInput } from './recorded.ts';
import { DEFAULT_MAX_STRONG_USD, Outcome, secondOpinion, STRONG_JUDGE } from './strong.ts';

const DATA_DIR = new URL('./data/', import.meta.url).pathname;
const DAILY_FILES = [
  `${DATA_DIR}lab-passk.local.jsonl`,
  outFile(Collection.configurational),
  outFile(Collection.configurational, LabProfile.pilot),
  outFile(Collection.adversarial),
  outFile(Collection.behavioral),
  outFile(Collection.bugHunt),
];
const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const MAX_ERROR_CHARS = 200;

const { values } = parseArgs({
  options: {
    files: { type: 'string' },
    model: { type: 'string', default: STRONG_JUDGE },
    'max-strong-usd': { type: 'string', default: String(DEFAULT_MAX_STRONG_USD) },
    authoritative: { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  },
});
if (!values.yes) throw new Error('paid calls: run again with --yes');

const env = { ...process.env };
const db = createDb(labDatabaseUrl(env), { max: 2 });
const budget = createBudget({ maxUsd: Number(values['max-strong-usd']), maxNeurons: NO_NEURONS });
const judge = paidJudge(values.model, { env, budget });
const jobs = allJobs();
const tally = { judged: 0, overruled: 0, failed: 0 };
const halt: { capped: string | null } = { capped: null };

for (const file of values.files?.split(',') ?? DAILY_FILES) {
  if (!existsSync(file)) continue;
  const records: LabRecord[] = [];
  for (const record of readRecords(file, labRecordSchema)) records.push(await review(record));
  writeFileSync(file, records.map((record) => JSON.stringify(record) + '\n').join(''));
}
const { judged, overruled, failed } = tally;
console.log(
  `Segundo juiz ${values.model}: ${String(judged)} julgadas de novo, ${String(overruled)} aprovadas por ele${values.authoritative ? '' : ' (sombra: o veredito grátis fica)'}, ${String(failed)} com erro; gasto ${formatUsd(budget.spent().microUsd)}.`,
);
if (halt.capped)
  console.log(`Parou de julgar de novo: ${halt.capped}. As restantes ficam sem confirmação.`);
await db.client.$disconnect();

async function review(record: LabRecord): Promise<LabRecord> {
  const job = jobOf(jobs, record.id);
  if (halt.capped || !job || !record.tenantId) return record;
  try {
    const result = await secondOpinion(record, {
      model: values.model,
      budget,
      passed: () => jobText(job, record.lines).passed,
      authoritative: values.authoritative,
      prepare: async () => {
        const input = await recordedInput(db, job, record);
        return { chars: judge.chars(input), judge: () => judge.judge(input, job, record.lines) };
      },
    });
    if (result.kind === Outcome.capped) halt.capped = result.reason;
    if (result.kind === Outcome.judged) count(result.record);
    return result.record;
  } catch (error) {
    // The paid judge's own error (HTTP, JSON): the free verdict stays, unconfirmed.
    tally.failed += 1;
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${record.id}: ${message.slice(0, MAX_ERROR_CHARS)}`);
    return record;
  }
}

function count(record: LabRecord): void {
  tally.judged += 1;
  if (record.strong?.failures.length === 0) tally.overruled += 1;
}
