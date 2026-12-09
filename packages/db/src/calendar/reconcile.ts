import { AppointmentStatus, CalendarSyncState } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';
import { toView } from '../agenda/view.ts';
import type { Calendars } from './link.ts';
import { finishBook, removeEvent } from './sync.ts';

export { CALENDAR_RECONCILE_QUEUE } from '../queue/definitions.ts';

// JOR-01 (H-124): an appointment whose Google write failed (`calendar_sync = failed`) is tried
// again by the reconcile job, at most MAX_CALENDAR_ATTEMPTS times. A live appointment gets its
// event (same deterministic id, so never twice); a cancelled one loses it. The patient was never
// told "confirmado" (spec 05): nothing is sent to them here.

export const MAX_CALENDAR_ATTEMPTS = 3;
const BATCH_PER_TENANT = 50;

export interface ReconcileResult {
  synced: number;
  failed: number;
  /** Rows that just used their last try: the professional is told about them. */
  exhausted: number;
}

interface Target {
  tenantId: string;
  appointmentId: string;
}

export const emptyReconcile = (): ReconcileResult => ({ synced: 0, failed: 0, exhausted: 0 });

/**
 * One tenant's failed rows. `calendars` is resolved only when there is something to try.
 * ponytail: one query per tenant per run; a due-tenants list when there are thousands.
 */
export async function reconcileCalendar(
  db: Db,
  { tenantId, calendars }: { tenantId: string; calendars: () => Promise<Calendars | null> },
): Promise<ReconcileResult> {
  const result = emptyReconcile();
  const rows = await db.withTenant(tenantId, (tx) =>
    tx.appointment.findMany({
      where: {
        calendarSync: CalendarSyncState.failed,
        calendarAttempts: { lt: MAX_CALENDAR_ATTEMPTS },
      },
      include: { service: true, professional: true },
      orderBy: { startsAt: 'asc' },
      take: BATCH_PER_TENANT,
    }),
  );
  if (rows.length === 0) return result;
  const links = await calendars();
  if (!links) return result;
  for (const row of rows) {
    const target = { tenantId, appointmentId: row.id };
    const done =
      row.status === AppointmentStatus.cancelled
        ? await retryRemove(db, links, { target, eventId: row.googleEventId })
        : (await finishBook(db, links, { view: toView(row), tenantId })).ok;
    if (done) result.synced += 1;
    else if ((await countAttempt(db, target)) >= MAX_CALENDAR_ATTEMPTS) result.exhausted += 1;
    else result.failed += 1;
  }
  return result;
}

/** A cancelled row: its event is deleted; without one there is nothing left to undo. */
async function retryRemove(
  db: Db,
  links: Calendars,
  { target, eventId }: { target: Target; eventId: string | null },
): Promise<boolean> {
  if (eventId) await removeEvent(db, links, target);
  const after = await db.withTenant(target.tenantId, (tx) =>
    eventId
      ? tx.appointment.findUniqueOrThrow({ where: { id: target.appointmentId } })
      : tx.appointment.update({
          where: { id: target.appointmentId },
          data: { calendarSync: CalendarSyncState.none },
        }),
  );
  return after.calendarSync !== CalendarSyncState.failed;
}

async function countAttempt(db: Db, target: Target): Promise<number> {
  const row = await db.withTenant(target.tenantId, (tx) =>
    tx.appointment.update({
      where: { id: target.appointmentId },
      data: { calendarAttempts: { increment: 1 } },
      select: { calendarAttempts: true },
    }),
  );
  return row.calendarAttempts;
}
