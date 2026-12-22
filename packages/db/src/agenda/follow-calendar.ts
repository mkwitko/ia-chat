import { AppointmentStatus } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';
import { cancelPendingMessages, scheduleMessages } from '../reminders/schedule.ts';
import { isSlotConflict } from './types.ts';

// H-225 (owner, 22/12/2026: the assistant as autonomous as possible, the professional involved as
// little as possible): when the professional drags one of our events to another time in Google,
// the appointment follows. The professional's own calendar wins; the reminders move with it.

const LIVE: AppointmentStatus[] = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export interface FollowRequest {
  tenantId: string;
  appointmentId: string;
  startsAt: Date;
  endsAt: Date;
  now: Date;
}

/** False when the appointment is no longer live or the new time collides with another one. */
export async function followCalendarTime(db: Db, req: FollowRequest): Promise<boolean> {
  try {
    return await db.withTenant(req.tenantId, async (tx) => {
      const moved = await tx.appointment.updateManyAndReturn({
        where: { id: req.appointmentId, status: { in: LIVE } },
        data: { startsAt: req.startsAt, endsAt: req.endsAt },
      });
      const [appointment] = moved;
      if (!appointment) return false;
      await cancelPendingMessages(tx, appointment.id);
      await scheduleMessages(tx, { tenantId: req.tenantId, appointment, now: req.now });
      return true;
    });
  } catch (error) {
    if (isSlotConflict(error)) return false;
    throw error;
  }
}
