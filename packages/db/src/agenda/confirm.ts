import {
  AppointmentCreator,
  AppointmentStatus,
  JourneyEventKind,
} from '../../generated/prisma/enums.ts';
import { agendaEvent, emitJourneyEvent } from '../journey/emit.ts';
import type { Db, Tx } from '../index.ts';
import { turnStillCurrent, type TurnRef } from '../conversation/send-lock.ts';
import { LIVE } from './guards.ts';
import { toView } from './view.ts';
import { AgendaError, type AgendaResult, type AppointmentView } from './types.ts';

export interface ConfirmRequest {
  tenantId: string;
  contactId: string;
  appointmentId: string;
  now: Date;
  turn?: TurnRef | undefined;
}

/**
 * RF-47: the patient answered "confirmar" to a reminder. Only a live future appointment of
 * this contact can be confirmed; confirming twice changes nothing.
 */
export async function confirmAppointment(
  db: Db,
  req: ConfirmRequest,
): Promise<AgendaResult<AppointmentView>> {
  return db.withTenant(req.tenantId, async (tx) => {
    if (req.turn && !(await turnStillCurrent(tx, req.turn)))
      return { ok: false, error: AgendaError.turnChanged } as const;
    return confirmIn(tx, req);
  });
}

/** The same confirmation inside a transaction already open (a button tap being stored, H-251). */
export async function confirmIn(
  tx: Tx,
  req: Omit<ConfirmRequest, 'turn'>,
): Promise<AgendaResult<AppointmentView>> {
  const found = await tx.appointment.findFirst({
    where: {
      id: req.appointmentId,
      contactId: req.contactId,
      status: { in: LIVE },
      startsAt: { gt: req.now },
    },
    include: { service: true, professional: true },
  });
  if (!found) return { ok: false, error: AgendaError.appointmentNotFound } as const;
  const updated = await tx.appointment.update({
    where: { id: found.id },
    data: { status: AppointmentStatus.confirmed },
    include: { service: true, professional: true },
  });
  const byAssistant = { ...req, createdBy: AppointmentCreator.ai };
  await emitJourneyEvent(tx, agendaEvent(byAssistant, JourneyEventKind.confirmed, found));
  return { ok: true, value: toView(updated) } as const;
}
