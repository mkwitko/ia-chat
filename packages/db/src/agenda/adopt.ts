import {
  AppointmentCreator,
  AppointmentStatus,
  CalendarSyncState,
} from '../../generated/prisma/enums.ts';
import type { Db, Tx } from '../index.ts';
import { afterBook } from './appointments.ts';
import { loadScope } from './availability.ts';
import { lockKey, synced } from './turn-write.ts';
import { toView } from './view.ts';
import {
  AgendaError,
  AgendaFailure,
  isSlotConflict,
  type AgendaResult,
  type AppointmentView,
} from './types.ts';

// H-224 (owner, 22/12/2026): an event the professional created in Google ("pedro 19h") becomes a
// real appointment of that patient. The event already exists, so it is adopted, never inserted
// again: the row stores its id as synced, and a later cancel or move deletes it by that id.
// The professional's own write: no availability or notice rules, only the exclusion constraint.

const LOCK_PREFIX = 'adopt:';

export interface AdoptRequest {
  tenantId: string;
  professionalId: string;
  contactId: string;
  serviceId: string;
  /** Google's id of the event being adopted. */
  eventId: string;
  startsAt: Date;
  endsAt: Date;
  /** H-301: who is attended when it is not the contact. */
  attendeeName?: string | undefined;
  now: Date;
}

export async function adoptCalendarEvent(
  db: Db,
  req: AdoptRequest,
): Promise<AgendaResult<AppointmentView>> {
  try {
    const work = synced(req, (tx) => adoptIn(tx, req));
    return { ok: true, value: await db.withTenant(req.tenantId, work) };
  } catch (error) {
    if (error instanceof AgendaFailure) return { ok: false, error: error.code };
    if (isSlotConflict(error)) return { ok: false, error: AgendaError.slotTaken };
    throw error;
  }
}

async function adoptIn(tx: Tx, req: AdoptRequest): Promise<AppointmentView> {
  await lockKey(tx, `${LOCK_PREFIX}${req.eventId}`);
  const include = { service: true, professional: true } as const;
  // A second tap (or a retry) finds the first adoption.
  const done = await tx.appointment.findFirst({
    where: { googleEventId: req.eventId, status: { not: AppointmentStatus.cancelled } },
    include,
  });
  if (done) return toView(done);
  const [service, professional, contact] = await Promise.all([
    tx.service.findFirst({ where: { id: req.serviceId, active: true } }),
    tx.professional.findFirst({ where: { id: req.professionalId } }),
    tx.contact.findFirst({ where: { id: req.contactId } }),
  ]);
  if (!service) throw new AgendaFailure(AgendaError.serviceNotFound);
  if (!professional) throw new AgendaFailure(AgendaError.professionalNotFound);
  // Another tenant's (or a deleted) patient reads as not found, like the panel's other writes.
  if (!contact) throw new AgendaFailure(AgendaError.appointmentNotFound);
  const { locationId } = await loadScope(tx);
  const created = await tx.appointment.create({
    data: {
      tenantId: req.tenantId,
      professionalId: professional.id,
      contactId: contact.id,
      serviceId: service.id,
      locationId,
      startsAt: req.startsAt,
      endsAt: req.endsAt,
      attendeeName: req.attendeeName ?? null,
      createdBy: AppointmentCreator.human,
      googleEventId: req.eventId,
      calendarSync: CalendarSyncState.synced,
    },
    include,
  });
  const booking = { ...req, key: `${LOCK_PREFIX}${req.eventId}` };
  await afterBook(tx, { ...booking, createdBy: AppointmentCreator.human, inChat: true }, created);
  return toView(created);
}
