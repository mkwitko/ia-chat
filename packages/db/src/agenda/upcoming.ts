import { AppointmentStatus } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';
import { cancelDeadline } from './guards.ts';
import type { AppointmentView } from './types.ts';
import { toView } from './view.ts';

const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

/** H-177: an appointment with the last instant the assistant may still cancel it (computed here). */
export type UpcomingView = AppointmentView & { cancelUntil: Date };

export async function listUpcoming(
  db: Db,
  req: { tenantId: string; contactId: string; now: Date },
): Promise<UpcomingView[]> {
  return db.withTenant(req.tenantId, async (tx) => {
    const rows = await tx.appointment.findMany({
      where: { contactId: req.contactId, status: { in: LIVE }, startsAt: { gte: req.now } },
      include: { service: true, professional: true },
      orderBy: { startsAt: 'asc' },
    });
    return Promise.all(
      rows.map(async (row) => ({
        ...toView(row),
        cancelUntil: await cancelDeadline(tx, row),
      })),
    );
  });
}
