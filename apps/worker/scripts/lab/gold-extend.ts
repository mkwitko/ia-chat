// Owner, 09/12/2026: the holdout grows to 30 conversations before any paid run (H-137 needs
// ≥ 30 owner labels). New items come from conversations already recorded (synthetic, no call):
// the newest batch first, one per persona, no persona already in a set, none repeating the prompt's words. Their judge input is rebuilt
// from the lab database (recorded.ts) and the checksum rewritten; the owner labels them on the
// page (pnpm lab:gold-page). Calls nothing.
//   pnpm lab:gold-extend --count 25 data/b7-*.local.jsonl
import { readRecords } from '@app/ai/lab';
import { createDb } from '@app/db';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { readGold, Split, writeSets, type GoldItem } from './gold-set.ts';
import { labDatabaseUrl } from './guard.ts';
import { guardedSources, HOLDOUT_SUM_FILE, holdoutChecksum, leakedSnippets } from './holdout.ts';
import { labRecordSchema, type LabRecord } from './record.ts';
import { allJobs, jobOf, recordedInput } from './recorded.ts';
import { Chaos } from './chaos.ts';
import type { LabJob } from './conversation.ts';
import { Plan } from '@app/db';

const REPEAT_MARK = '#';
const SCRIPT_MARK = '|';
const CHAOS_PREFIX = 'caos-';
const MIN_LINES = 3;
const NEW_LINE = '\n';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { count: { type: 'string', default: '25' }, batch: { type: 'string', default: 'b7' } },
});
const count = Number(values.count);
const gold = readGold();
// H-137: a script (persona) already in any set stays out, so the holdout is unseen by the tuning.
const personas = new Set(gold.map((item) => item.id.split(SCRIPT_MARK)[0] ?? item.id));
const picked: LabRecord[] = [];
for (const file of positionals)
  for (const record of readRecords(file, labRecordSchema)) {
    const fresh = !personas.has(record.persona);
    if (!fresh || record.error || !record.tenantId) continue;
    if (record.lines.length < MIN_LINES) continue;
    picked.push(record);
    personas.add(record.persona);
  }

// Recorded before H-116 (08/12/2026), when Essencial could not book: the facts rebuilt today no
// longer say so. Autonomy off is a chaos switch the judge's facts do not state. Both stay out.
const stale = (job: LabJob) => job.cell.plan === Plan.essencial || isChaos(job, Chaos.autonomyOff);
const isChaos = (job: LabJob, chaos: string) => job.id.startsWith(`${CHAOS_PREFIX}${chaos}`);

const db = createDb(labDatabaseUrl({ ...process.env }), { max: 2 });
const jobs = allJobs();
const added: GoldItem[] = [];
const sources = guardedSources();
for (const record of picked) {
  if (added.length >= count) break;
  const job = jobOf(jobs, record.id);
  if (!job) throw new Error(`no job for ${record.id}`);
  if (stale(job)) continue;
  const item: GoldItem = {
    id: `${record.id}${REPEAT_MARK}${values.batch}`,
    split: Split.holdout,
    // The recorded judge's verdict as the agent label; the owner's label takes precedence.
    product: !record.passed,
    input: await recordedInput(db, job, record),
    judges: {
      lab_judge: record.judge?.failures ?? [],
      findings: record.findings.map((f) => f.invariant),
      checks: record.checks,
    },
  };
  // H-137: a conversation that repeats the prompt's own words (the clinic's script) stays out.
  if (!leakedSnippets([item], sources).length) added.push(item);
}
await db.client.$disconnect();
if (added.length < count) throw new Error(`only ${String(added.length)} new conversations`);
const items = [...gold, ...added];
await writeSets(items);
const holdout = items.filter((item) => item.split === Split.holdout);
writeFileSync(HOLDOUT_SUM_FILE, holdoutChecksum(holdout) + NEW_LINE);
console.log(`Holdout: ${String(holdout.length)} conversas (${String(added.length)} novas).`);
