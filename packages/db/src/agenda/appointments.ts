import { MS_PER_MINUTE } from '@app/core';
import {
  AppointmentCreator,
  AppointmentStatus,
  CalendarSyncState,
  JourneyEventKind,
} from '../../generated/prisma/enums.ts';
import { agendaEvent, emitJourneyEvent } from '../journey/emit.ts';
import type { Appointment } from '../../generated/prisma/client.ts';
import type { Db, Tx } from '../index.ts';
import { finishBook, removeEvent } from '../calendar/sync.ts';
import type { Calendars } from '../calendar/link.ts';
import type { TurnRef } from '../conversation/send-lock.ts';
import { lockKey, synced } from './turn-write.ts';
import { assertBelowLimit, assertNotice, ownedLive, professionalFor } from './guards.ts';
import { loadScope } from './availability.ts';
import { toView } from './view.ts';
import { rebookSource, settleWaitlist } from './waitlist.ts';
import { cancelPendingMessages, scheduleMessages } from '../reminders/schedule.ts';
import {
  dropDeposit,
  followPaidDeposit,
  holdDeposit,
  pendingDepositOf,
  type DepositHold,
} from '../deposit/deposits.ts';
import {
  AgendaError,
  AgendaFailure,
  isExclusionViolation,
  type AgendaResult,
  type AppointmentView,
} from './types.ts';

// Spec 05: the appointments table is the source of truth; the exclusion constraint decides
// double bookings (A-10). Every function is one transaction, so a failure leaves nothing behind.

export interface BookRequest {
  tenantId: string;
  contactId: string;
  serviceId: string;
  /** Who serves; absent: the first professional performing the service who is free then. */
  professionalId?: string | undefined;
  startsAt: Date;
  /** One per turn and action: a retried call returns the first result. */
  key: string;
  createdBy: AppointmentCreator;
  now: Date;
  /** Connected calendars (E-21, H-45): the professional's is revalidated and gets the event. */
  calendar?: Calendars | undefined;
  /** H-52: hold the slot until the deposit is confirmed; no message goes out before that. */
  deposit?: DepositHold | undefined;
  /** Assistant tools: refuse if the conversation moved on before the commit. */
  turn?: TurnRef | undefined;
}

export interface MoveRequest extends Omit<BookRequest, 'serviceId'> {
  appointmentId: string;
}

export interface CancelRequest {
  /** The professional (human) is not bound by the patient's notice window (RF-44 is for patients). */
  createdBy?: AppointmentCreator;
  tenantId: string;
  contactId: string;
  appointmentId: string;
  now: Date;
  calendar?: Calendars | undefined;
  turn?: TurnRef | undefined;
}

export async function bookAppointment(db: Db, req: BookRequest) {
  const result = await runAgenda(
    db,
    req.tenantId,
    synced(req, (tx) => bookIn(tx, req)),
  );
  if (!result.ok) return result;
  return finishBook(db, req.calendar, { view: result.value, tenantId: req.tenantId });
}

/** RF-43: the old time is released only if the new one was written (one transaction). */
export async function rescheduleAppointment(db: Db, req: MoveRequest) {
  const moved = await runAgenda(
    db,
    req.tenantId,
    synced(req, (tx) => moveIn(tx, req)),
  );
  if (!moved.ok) return moved;
  const booked = await finishBook(db, req.calendar, { view: moved.value, tenantId: req.tenantId });
  if (booked.ok)
    await removeEvent(db, req.calendar, {
      tenantId: req.tenantId,
      appointmentId: req.appointmentId,
    });
  return booked;
}

export async function cancelAppointment(db: Db, req: CancelRequest) {
  const result = await runAgenda(
    db,
    req.tenantId,
    synced(req, (tx) => cancelIn(tx, req)),
  );
  if (result.ok)
    await removeEvent(db, req.calendar, {
      tenantId: req.tenantId,
      appointmentId: req.appointmentId,
    });
  return result;
}

async function runAgenda<T>(
  db: Db,
  tenantId: string,
  work: (tx: Tx) => Promise<T>,
): Promise<AgendaResult<T>> {
  try {
    return { ok: true, value: await db.withTenant(tenantId, work) };
  } catch (error) {
    if (error instanceof AgendaFailure) return { ok: false, error: error.code };
    if (isExclusionViolation(error)) return { ok: false, error: AgendaError.slotTaken };
    throw error;
  }
}

async function bookIn(tx: Tx, req: BookRequest): Promise<AppointmentView> {
  await lockKey(tx, req.key);
  const done = await tx.appointment.findFirst({
    where: { idempotencyKey: req.key },
    include: { service: true, professional: true },
  });
  if (done) return toView(done);
  const scope = await loadScope(tx);
  const service = await tx.service.findFirst({ where: { id: req.serviceId, active: true } });
  if (!service) throw new AgendaFailure(AgendaError.serviceNotFound);
  await assertBelowLimit(tx, req);
  const endsAt = new Date(req.startsAt.getTime() + service.durationMinutes * MS_PER_MINUTE);
  const professionalId = await professionalFor(tx, { scope, req, service });
  const calendar = req.calendar?.(professionalId);
  const created = await tx.appointment.create({
    data: {
      tenantId: req.tenantId,
      professionalId,
      contactId: req.contactId,
      serviceId: service.id,
      locationId: scope.locationId,
      startsAt: req.startsAt,
      endsAt,
      createdBy: req.createdBy,
      idempotencyKey: req.key,
      calendarSync: calendar ? CalendarSyncState.failed : CalendarSyncState.none,
      rescheduledFromId: await rebookSource(tx, req),
    },
    include: { service: true, professional: true },
  });
  await settleWaitlist(tx, {
    contactId: req.contactId,
    serviceId: service.id,
    startsAt: req.startsAt,
  });
  await afterBook(tx, req, created);
  return toView(created);
}

/** The deposit hold or the reminders, and the journey event (JOR-02), in the booking's transaction. */
async function afterBook(tx: Tx, req: BookRequest, created: Appointment) {
  if (req.deposit)
    await holdDeposit(tx, { tenantId: req.tenantId, appointmentId: created.id, hold: req.deposit });
  else await scheduleMessages(tx, { tenantId: req.tenantId, appointment: created, now: req.now });
  await emitJourneyEvent(tx, agendaEvent(req, JourneyEventKind.booked, created));
}

async function moveIn(tx: Tx, req: MoveRequest): Promise<AppointmentView> {
  await lockKey(tx, req.key);
  const done = await tx.appointment.findFirst({
    where: { idempotencyKey: req.key },
    include: { service: true, professional: true },
  });
  if (done) return toView(done);
  const old = await ownedLive(tx, req);
  if (req.createdBy !== AppointmentCreator.human)
    await assertNotice(tx, { startsAt: old.startsAt, now: req.now, serviceId: old.serviceId });
  await tx.appointment.update({
    where: { id: old.id },
    data: { status: AppointmentStatus.cancelled },
  });
  await cancelPendingMessages(tx, old.id);
  const waiting = await pendingDepositOf(tx, old.id);
  const moved = await bookIn(tx, {
    ...req,
    deposit: waiting ? { paymentId: waiting.id } : undefined,
    serviceId: old.serviceId,
    professionalId: req.professionalId ?? old.professionalId,
  });
  await followPaidDeposit(tx, { from: old.id, to: moved.id });
  return moved;
}

async function cancelIn(tx: Tx, req: CancelRequest): Promise<AppointmentView> {
  const found = await tx.appointment.findFirst({
    where: { id: req.appointmentId, contactId: req.contactId },
    include: { service: true, professional: true },
  });
  if (!found) throw new AgendaFailure(AgendaError.appointmentNotFound);
  if (found.status === AppointmentStatus.cancelled) return toView(found);
  if (req.createdBy !== AppointmentCreator.human)
    await assertNotice(tx, {
      startsAt: found.startsAt,
      now: req.now,
      serviceId: found.serviceId,
    });
  const updated = await tx.appointment.update({
    where: { id: found.id },
    data: { status: AppointmentStatus.cancelled },
    include: { service: true, professional: true },
  });
  await cancelPendingMessages(tx, found.id);
  await dropDeposit(tx, found.id);
  // ponytail: another live booking of the contact does not keep the stage at "booked".
  await emitJourneyEvent(tx, agendaEvent(req, JourneyEventKind.cancelled, found));
  return toView(updated);
}
