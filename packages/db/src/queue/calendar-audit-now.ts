import { setTimeout as wait } from 'node:timers/promises';
import type { PgBoss } from 'pg-boss';
import * as z from 'zod';
import { CALENDAR_AUDIT_QUEUE } from './definitions.ts';
import { sendTenantJob } from './tenant-job.ts';

// H-237: "Atualizar" on the agenda runs the calendar audit of one tenant now, instead of waiting
// for the hour. The worker does the work; the panel waits a little for its result.

const POLL_MS = 500;
const WAIT_MS = 15_000;
const COMPLETED = 'completed';

/** What the audit job returns to pg-boss; `skipped`: the calendar could not be read. */
const auditOutput = z.object({
  divergences: z.number(),
  repaired: z.number(),
  skipped: z.number(),
});
export type CalendarAuditOutput = z.infer<typeof auditOutput>;

/** Null: still running (or failed and waiting for its retry) when the wait ended. */
export type AuditCalendarNow = (tenantId: string) => Promise<CalendarAuditOutput | null>;

/** The hourly schedule carries no tenant (every one); the button carries one. */
export const auditScope = z.object({ tenantId: z.uuid().optional() });

export function calendarAuditNow(boss: PgBoss, waitMs = WAIT_MS): AuditCalendarNow {
  const queue = CALENDAR_AUDIT_QUEUE.name;
  return async (tenantId) => {
    const id = await sendTenantJob({ boss, queue, job: { tenantId, data: {} } });
    if (!id) return null;
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      await wait(POLL_MS);
      const [job] = await boss.findJobs(queue, { id });
      if (job?.state === COMPLETED) return auditOutput.parse(job.output);
    }
    return null;
  };
}
