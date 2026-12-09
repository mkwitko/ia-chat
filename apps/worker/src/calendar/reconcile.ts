import { googleCalendarConfig, googleCalendarEnvSchema } from '@app/core';
import {
  CALENDAR_RECONCILE_QUEUE,
  createCalendarResolver,
  emptyReconcile,
  reconcileCalendar,
  TenantStatus,
  type CalendarResolver,
  type Db,
  type ReconcileResult,
} from '@app/db';
import type { Alert } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import type { Deliver } from '../notify/push.ts';
import type { Notice } from '../notify/reasons.ts';

// JOR-01 (H-124): every 15 minutes, the Google writes that failed are tried again, 3 times at
// most; then the professional is told (push, no patient name, RN-38) and the panel keeps showing
// "Não sincronizado com o Google". The patient was never told "confirmado".

const EVERY_15_MINUTES = '*/15 * * * *';
const RECONCILED = 'calendar reconcile done';
const NOTICE_REASON = 'calendar_sync_failed';

export const CALENDAR_NOTICE: Notice = {
  title: 'Agendamento fora do Google Agenda',
  body: 'Um agendamento não entrou no seu Google Agenda depois de 3 tentativas. Confira na agenda do painel.',
  url: '/agenda',
  tag: NOTICE_REASON,
  urgent: false,
};

export interface CalendarSweepDeps {
  db: Db;
  resolver: CalendarResolver;
  deliver: Deliver;
  /** Tests and one-off runs: only this tenant. */
  onlyTenantId?: string;
}

export async function sweepCalendars(deps: CalendarSweepDeps): Promise<ReconcileResult> {
  const total = emptyReconcile();
  const tenants = await deps.db.client.tenant.findMany({
    where: {
      status: { not: TenantStatus.cancelled },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: { id: true },
  });
  for (const { id } of tenants) {
    const result = await reconcileCalendar(deps.db, {
      tenantId: id,
      calendars: () => deps.resolver(id),
    });
    if (result.exhausted > 0)
      await deps.deliver(id, CALENDAR_NOTICE, { reason: NOTICE_REASON, count: result.exhausted });
    total.synced += result.synced;
    total.failed += result.failed;
    total.exhausted += result.exhausted;
  }
  return total;
}

export interface CalendarReconcileWiring {
  boss: PgBoss;
  db: Db;
  alert: Alert;
  deliver: Deliver;
  source: Record<string, string | undefined>;
  log: (fields: object, message: string) => void;
}

/** Without the Google credentials there is no calendar to reconcile: nothing is scheduled. */
export async function startCalendarReconcile(wiring: CalendarReconcileWiring): Promise<void> {
  const { boss, db, alert, deliver, log } = wiring;
  const google = googleCalendarConfig(googleCalendarEnvSchema.parse(wiring.source));
  if (!google) return;
  const resolver = createCalendarResolver({ db, config: google, alert });
  await boss.schedule(CALENDAR_RECONCILE_QUEUE.name, EVERY_15_MINUTES);
  await boss.work(CALENDAR_RECONCILE_QUEUE.name, async () => {
    const result = await sweepCalendars({ db, resolver, deliver });
    if (Object.values(result).some(Boolean)) log(result, RECONCILED);
  });
}
