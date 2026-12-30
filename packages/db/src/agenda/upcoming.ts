import { AppointmentStatus } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';
import { cancelDeadline, moveLimit } from './guards.ts';
import type { AppointmentView } from './types.ts';
import { toView } from './view.ts';

const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

/** H-177: an appointment with the last instants the assistant may still cancel or (H-292) move it (computed here). */
export type UpcomingView = AppointmentView & {
  cancelUntil: Date;
  moveUntil: Date;
  /** H-301: past the notice, movable only within the visit's own day. */
  sameDayOnly: boolean;
};

/** Until it ends (H-261): a late patient still has the visit that started ten minutes ago. */
export async function listUpcoming(
  db: Db,
  req: { tenantId: string; contactId: string; now: Date },
): Promise<UpcomingView[]> {
  return db.withTenant(req.tenantId, async (tx) => {
    const rows = await tx.appointment.findMany({
      where: { contactId: req.contactId, status: { in: LIVE }, endsAt: { gt: req.now } },
      include: { service: true, professional: true },
      orderBy: { startsAt: 'asc' },
    });
    return Promise.all(
      rows.map(async (row) => {
        const { until, sameDayOnly } = await moveLimit(tx, row, req.now);
        const cancelUntil = await cancelDeadline(tx, row);
        return { ...toView(row), cancelUntil, moveUntil: until, sameDayOnly };
      }),
    );
  });
}
