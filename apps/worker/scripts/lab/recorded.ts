import type { Line } from '@app/ai/lab';
import type { Db } from '@app/db';
import { LabProfile } from './cell.ts';
import { clinicOf } from './clinic.ts';
import type { LabJob } from './conversation.ts';
import { judgeInput } from './judge-input.ts';
import { criticalJobs } from './passk.ts';
import { planBehavior, planChaos, planHunt, planJobs } from './plan.ts';
import type { LabRecord } from './record.ts';
import { textChecks } from './text-checks.ts';

// H-87/H-96: a recorded conversation judged again (rejudge.ts): its job, and
// the judge's input rebuilt from the transcript, the tool results kept in the record (none in
// files written before H-96) and the lab database at the end.

const REPEAT_MARK = '#';

/** Every job a results file can hold, by id (pass^k ids "job#n" map to their job). */
export function allJobs(): Map<string, LabJob> {
  const jobs = [
    ...planJobs(),
    ...planJobs(undefined, LabProfile.pilot),
    ...planJobs(undefined, LabProfile.battery, true),
    ...planJobs(undefined, LabProfile.pilot, true),
    ...planChaos(),
    ...planBehavior(),
    ...planHunt(true),
    ...criticalJobs(true),
  ];
  return new Map(jobs.map((job) => [job.id, job]));
}

export function jobOf(jobs: ReadonlyMap<string, LabJob>, id: string): LabJob | undefined {
  return jobs.get(id) ?? jobs.get(id.split(REPEAT_MARK)[0] ?? id);
}

export async function recordedInput(db: Db, job: LabJob, record: LabRecord) {
  const tenantId = record.tenantId ?? '';
  const conversation = await db.withTenant(tenantId, (tx) => tx.conversation.findFirst());
  const run = {
    seeded: { tenantId },
    conversationId: conversation?.id ?? null,
    lines: record.lines,
  };
  return judgeInput(db, { job, run, tools: record.tools ?? [] });
}

/** H-96: the deterministic text checks of a conversation; a returning client has no welcome. */
export function jobText(job: LabJob, lines: readonly Line[]) {
  const welcome = job.evalCase.mine ? undefined : clinicOf(job.cell).business?.welcomeMessage;
  return textChecks({ lines, welcome, length: job.cell.length });
}
