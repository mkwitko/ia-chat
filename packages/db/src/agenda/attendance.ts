import {
  AppointmentCreator,
  AppointmentStatus,
  JourneyEventKind,
} from '../../generated/prisma/enums.ts';
import { agendaEvent, emitJourneyEvent } from '../journey/emit.ts';
import type { Db } from '../index.ts';
import { withStageSync } from '../customers/sync.ts';
import { syncPackageDebit } from '../packages/debit.ts';
import { AgendaError, AgendaFailure, type AgendaResult } from './types.ts';

// Spec 05 / spec 10: after the time, the owner marks "compareceu" or "faltou". It feeds the
// customer's stage, the no-show rate and the client's session package (research 09 #7); no rate
// is ever computed without a mark.

export const Attendance = { attended: 'attended', noShow: 'no_show' } as const;
export type Attendance = (typeof Attendance)[keyof typeof Attendance];

const STATUS_OF: Readonly<Record<Attendance, AppointmentStatus>> = {
  [Attendance.attended]: AppointmentStatus.completed,
  [Attendance.noShow]: AppointmentStatus.no_show,
};
const JOURNEY_OF: Readonly<Record<Attendance, JourneyEventKind>> = {
  [Attendance.attended]: JourneyEventKind.attended,
  [Attendance.noShow]: JourneyEventKind.no_show,
};
const MARKABLE: readonly AppointmentStatus[] = [
  AppointmentStatus.scheduled,
  AppointmentStatus.confirmed,
  AppointmentStatus.completed,
  AppointmentStatus.no_show,
];

export interface MarkRequest {
  tenantId: string;
  appointmentId: string;
  outcome: Attendance;
  now: Date;
}

/** A mark can be corrected (compareceu <-> faltou); a cancelled or future appointment cannot be marked. */
export async function markAttendance(
  db: Db,
  req: MarkRequest,
): Promise<AgendaResult<{ id: string; contactId: string; status: AppointmentStatus }>> {
  try {
    const value = await db.withTenant(req.tenantId, async (tx) => {
      const found = await tx.appointment.findFirst({ where: { id: req.appointmentId } });
      if (!found) throw new AgendaFailure(AgendaError.appointmentNotFound);
      if (!MARKABLE.includes(found.status)) throw new AgendaFailure(AgendaError.notMarkable);
      if (found.startsAt > req.now) throw new AgendaFailure(AgendaError.notStarted);
      const scope = { tenantId: req.tenantId, contactId: found.contactId, now: req.now };
      const marked = await withStageSync(tx, scope, () =>
        tx.appointment.update({
          where: { id: found.id },
          data: { status: STATUS_OF[req.outcome] },
          select: { id: true, contactId: true, status: true },
        }),
      );
      await syncPackageDebit(tx, {
        tenantId: req.tenantId,
        contactId: found.contactId,
        appointmentId: found.id,
        attended: req.outcome === Attendance.attended,
        people: found.people,
      });
      const byProfessional = { ...scope, createdBy: AppointmentCreator.human };
      await emitJourneyEvent(tx, agendaEvent(byProfessional, JOURNEY_OF[req.outcome], found));
      return marked;
    });
    return { ok: true, value };
  } catch (error) {
    if (error instanceof AgendaFailure) return { ok: false, error: error.code };
    throw error;
  }
}
