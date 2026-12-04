// H-87: the naturalness judge alone, again, on conversations already recorded: same transcript,
// the database at the end read back from the lab database. Calibrates the judge prompt without
// re-running a conversation. Prints each conversation's tags before (as recorded) and now.
//   pnpm lab:rejudge --out <file> [--gemini-judge @gemini/<model>] [--max-gemini-requests N]
import { DEFAULT_JUDGE, readExamples, readRecords, judgeLines } from '@app/ai/lab';
import { createDb } from '@app/db';
import { parseArgs } from 'node:util';
import { labDatabaseUrl } from './guard.ts';
import { labRecordSchema, type LabRecord } from './job.ts';
import { judgeInput } from './judge-input.ts';
import { planJobs } from './plan.ts';
import { ChatProvider, GEMINI_JUDGE, roleSource } from './providers.ts';
import { withoutJsonMode } from './wiring.ts';

const DEFAULT_MAX_REQUESTS = 250;
const NO_GATEWAY = 'rejudge runs on free tiers only';
const NONE = '-';
const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    'gemini-judge': { type: 'string', default: GEMINI_JUDGE },
    'max-gemini-requests': { type: 'string', default: String(DEFAULT_MAX_REQUESTS) },
  },
});
if (!values.out) throw new Error('--out <file> is required');

const env = { ...process.env };
const db = createDb(labDatabaseUrl(env), { max: 2 });
const role = {
  provider: ChatProvider.auto,
  gemini: values['gemini-judge'],
  workersAi: DEFAULT_JUDGE,
};
const source = roleSource(role, {
  env,
  resolver: () => {
    throw new Error(NO_GATEWAY);
  },
  maxGeminiRequests: Number(values['max-gemini-requests']),
});
const chat = withoutJsonMode(source.chat);
const jobs = new Map(planJobs().map((job) => [job.id, job]));
const examples = readExamples();
const before: string[] = [];
const after: string[] = [];

for (const record of readRecords(values.out, labRecordSchema)) {
  const tags = await rejudge(record);
  before.push(...(record.judge?.failures ?? []));
  after.push(...tags);
  console.log(`${record.persona}: ${list(record.judge?.failures)} → ${list(tags)}`);
}
console.log(`Juiz ${source.model}. Antes: ${tally(before)}`);
console.log(`Agora: ${tally(after)}`);
await db.client.$disconnect();

async function rejudge(record: LabRecord): Promise<string[]> {
  const job = jobs.get(record.id);
  if (!job || !record.tenantId) return [];
  const tenantId = record.tenantId;
  const conversation = await db.withTenant(tenantId, (tx) => tx.conversation.findFirst());
  const run = {
    seeded: { tenantId },
    conversationId: conversation?.id ?? null,
    lines: record.lines,
  };
  const input = await judgeInput(db, { job, run });
  return (await judgeLines(chat, input, examples)).failures;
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
