// H-87: the naturalness judge alone, again, on conversations already recorded: same transcript,
// the database at the end read back from the lab database. Calibrates the judge prompt without
// re-running a conversation. Prints each conversation's tags before (as recorded) and now.
// H-88: Gemini only (no Workers AI fallback, so one run measures one model); a daily quota stops
// the run cleanly; --labels <json> ({persona or record id: "product"|"lab"|"acceptable"}, the
// triage) prints the agreement: a product failure should fail, the rest should pass.
// H-96: --review judges on the quality_review route plus Jev instead (the second-opinion
// calibration), only the labelled records, under --max-usd (default 0.40), with the cost.
//   pnpm lab:rejudge --out <file> [--gemini-judge @gemini/<model>] [--labels <json>]
//   pnpm lab:rejudge --out <file> --labels <json> --review --yes
import {
  createBudget,
  DEFAULT_JUDGE,
  formatUsd,
  readExamples,
  readRecords,
  judgeLines,
  Verdict,
  type JudgeOutput,
} from '@app/ai/lab';
import { createDb } from '@app/db';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import * as z from 'zod';
import { labDatabaseUrl } from './guard.ts';
import { excuseJudge } from './judge-input.ts';
import { reviewJudge } from './review-judge.ts';
import { ChatProvider, GEMINI_JUDGE, roleSource } from './providers.ts';
import { isQuotaError } from './quota.ts';
import { labRecordSchema, type LabRecord } from './record.ts';
import { allJobs, jobOf, jobText, recordedInput } from './recorded.ts';
import { estimateCost } from './strong.ts';
import { demote } from './text-checks.ts';
import { withoutJsonMode } from './wiring.ts';

const DEFAULT_MAX_REQUESTS = 250;
const DEFAULT_MAX_USD = 0.4;
const NO_NEURONS = Number.MAX_SAFE_INTEGER;
const NO_GATEWAY = 'rejudge runs on free tiers only';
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
    review: { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
    'max-usd': { type: 'string', default: String(DEFAULT_MAX_USD) },
    'gemini-judge': { type: 'string', default: GEMINI_JUDGE },
    'max-gemini-requests': { type: 'string', default: String(DEFAULT_MAX_REQUESTS) },
  },
});
if (!values.out) throw new Error('--out <file> is required');
if (values.review && !values.yes) throw new Error('--review is paid: run again with --yes');

const env = { ...process.env };
const db = createDb(labDatabaseUrl(env), { max: 2 });
const budget = createBudget({ maxUsd: Number(values['max-usd']), maxNeurons: NO_NEURONS });
const paid = values.review ? reviewJudge({ env, budget, db }) : null;
const free = paid ? null : freeChat();
const jobs = allJobs();
const examples = readExamples();
const labels = values.labels
  ? labelsSchema.parse(JSON.parse(readFileSync(values.labels, 'utf8')))
  : {};
const before: string[] = [];
const after: string[] = [];
const agreement = { judged: 0, agreed: 0 };

for (const record of readRecords(values.out, labRecordSchema)) {
  const label = labels[record.id] ?? labels[record.persona];
  if (paid && !label) continue;
  const judged = await attempt(record);
  if (!judged || judged === CAPPED) break;
  if (judged === SKIPPED) continue;
  before.push(...(record.judge?.failures ?? []));
  after.push(...judged.failures);
  if (label) count(label, judged.verdict === Verdict.fail);
  console.log(
    `${record.persona} [${label ?? NONE}]: ${list(record.judge?.failures)} → ${list(judged.failures)}`,
  );
}
console.log(`Juiz ${paid?.model ?? values['gemini-judge']}. Antes: ${tally(before)}`);
console.log(`Agora: ${tally(after)}`);
const { judged, agreed } = agreement;
if (judged) console.log(`Concordância com a triagem: ${String(agreed)}/${String(judged)}`);
if (paid) console.log(`Gasto: ${formatUsd(budget.spent().microUsd)}`);
await db.client.$disconnect();

function freeChat() {
  const role = {
    provider: ChatProvider.gemini,
    gemini: values['gemini-judge'],
    workersAi: DEFAULT_JUDGE,
  };
  const source = roleSource(role, {
    env: { ...env, CLOUDFLARE_AI_TOKEN: undefined },
    resolver: () => {
      throw new Error(NO_GATEWAY);
    },
    maxGeminiRequests: Number(values['max-gemini-requests']),
  });
  return withoutJsonMode(source.chat);
}

/** The judge's answer; null when the daily quota ran out (the run stops there). */
async function attempt(record: LabRecord) {
  try {
    return await rejudge(record);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${record.persona}: ${message.slice(0, MAX_ERROR_CHARS)}`);
    // A daily quota ends the run; a call that gave up (per-minute limit, 503) skips one.
    return isQuotaError(message) ? null : SKIPPED;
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
  if (!paid)
    return excuseJudge(job, await judgeLines(free ?? never(), input, examples), record.lines);
  const reason = budget.stopReason(estimateCost(paid.model, paid.chars(input)));
  if (reason) console.error(`Parou: ${reason}`);
  if (reason) return CAPPED;
  // As the daily second opinion runs: tags a passing deterministic check covers are advisory.
  const { output } = await paid.judge(input, job, {
    lines: record.lines,
    tenantId: record.tenantId,
  });
  const { judge, advisory } = demote(output, jobText(job, record.lines).passed);
  if (advisory.length) console.log(`  ${record.persona} aviso: ${advisory.join(', ')}`);
  return judge;
}

function never(): never {
  throw new Error(NO_GATEWAY);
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
