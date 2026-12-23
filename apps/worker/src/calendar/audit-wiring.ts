import { googleCalendarConfig, googleCalendarEnvSchema } from '@app/core';
import { auditScope, CALENDAR_AUDIT_QUEUE, createCalendarResolver, type Db } from '@app/db';
import type { Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import type { Deliver } from '../notify/push.ts';
import { auditCalendars } from './audit.ts';

const HOURLY = '25 * * * *';
const AUDITED = 'calendar audit done';

export interface CalendarAuditWiring {
  boss: PgBoss;
  db: Db;
  alert: Alert;
  deliver: Deliver;
  source: Record<string, string | undefined>;
  log: (fields: object, message: string) => void;
}

/** H-176: without the Google credentials there is no calendar to compare: nothing is scheduled. */
export async function startCalendarAudit(wiring: CalendarAuditWiring): Promise<void> {
  const { boss, db, alert, deliver, log } = wiring;
  const google = googleCalendarConfig(googleCalendarEnvSchema.parse(wiring.source));
  if (!google) return;
  const resolver = createCalendarResolver({ db, config: google, alert });
  await boss.schedule(CALENDAR_AUDIT_QUEUE.name, HOURLY);
  await boss.work(CALENDAR_AUDIT_QUEUE.name, async ([job]) => {
    // H-237: the panel's button asks for one tenant and reads the returned result.
    const { tenantId } = auditScope.parse(job?.data ?? {});
    const only = tenantId ? { onlyTenantId: tenantId } : {};
    const result = await auditCalendars({ db, resolver, deliver, alert, ...only });
    log(result, AUDITED);
    return result;
  });
}
