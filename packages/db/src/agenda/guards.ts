import {
  LateMove,
  MINUTES_PER_DAY,
  MS_PER_MINUTE,
  ONE_PERSON,
  parseBusinessProfile,
} from '@app/core';
import { AppointmentCreator, AppointmentStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import { loadScope, slotsIn, type AgendaScope } from './availability.ts';
import type { BookRequest, MoveRequest } from './appointments.ts';
import { localDayRange } from './day.ts';
import { performersOf } from './professionals.ts';
import { assertNotHeld } from './holds.ts';
import { AgendaError, AgendaFailure, MAX_FUTURE_APPOINTMENTS } from './types.ts';

// The rules a booking or a cancellation must pass (spec 05).

export const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];
const ONE_MS = 1;
/** H-268: whoever just booked by mistake can still undo it alone. */
const BOOKING_GRACE_MINUTES = 30;

/**
 * H-122 (review item 9): a written policy ("manhã: até a noite anterior") is free text the code
 * does not read; within a day of the visit the professional applies it, never the assistant.
 */
// ponytail: a written policy longer than a day (48 h) still relies on the prompt; a structured
// notice per service is the upgrade.
const WRITTEN_POLICY_NOTICE_MINUTES = MINUTES_PER_DAY;

interface BookedVisit {
  startsAt: Date;
  serviceId: string;
  createdAt: Date;
  createdBy: AppointmentCreator;
  rescheduledFromId: string | null;
}

/** H-177: the last instant a cancellation is still the assistant's; later it is the professional's. */
export async function cancelDeadline(tx: Tx, visit: BookedVisit): Promise<Date> {
  const { cancelNoticeMinutes, lateMove } = await loadScope(tx);
  const notice = (await hasWrittenPolicy(tx, visit.serviceId))
    ? Math.max(cancelNoticeMinutes, WRITTEN_POLICY_NOTICE_MINUTES)
    : cancelNoticeMinutes;
  // H-301: a late move is a new row; its 30 minutes of grace would be a way to cancel late.
  const moved = lateMove !== LateMove.no && visit.rescheduledFromId !== null;
  return deadlineOf(moved ? { ...visit, createdBy: AppointmentCreator.human } : visit, notice);
}

/** H-292: the last instant the assistant may move a visit; without its own notice, the cancellation's. */
async function rescheduleDeadline(tx: Tx, visit: BookedVisit): Promise<Date> {
  const { rescheduleNoticeMinutes: notice } = await loadScope(tx);
  return notice === undefined ? cancelDeadline(tx, visit) : deadlineOf(visit, notice);
}

export interface MoveLimit {
  until: Date;
  /** Past the notice, and only another time on the visit's own day is allowed. */
  sameDayOnly: boolean;
}

/** H-301: past the notice, the clinic may still allow the move, on the same day or on any day. */
export async function moveLimit(tx: Tx, visit: BookedVisit, now: Date): Promise<MoveLimit> {
  const until = await rescheduleDeadline(tx, visit);
  const { lateMove } = await loadScope(tx);
  if (now <= until || lateMove === LateMove.no) return { until, sameDayOnly: false };
  return { until: visit.startsAt, sameDayOnly: lateMove === LateMove.sameDay };
}

export async function assertMovable(tx: Tx, visit: BookedVisit, req: MoveRequest): Promise<void> {
  const { until, sameDayOnly } = await moveLimit(tx, visit, req.now);
  assertBefore(until, req.now);
  if (!sameDayOnly) return;
  const { timezone } = await loadScope(tx);
  const day = localDayRange(visit.startsAt, timezone);
  if (req.startsAt < day.start || req.startsAt >= day.end)
    throw new AgendaFailure(AgendaError.sameDayOnly);
}

function deadlineOf(visit: BookedVisit, noticeMinutes: number): Date {
  const byNotice = visit.startsAt.getTime() - noticeMinutes * MS_PER_MINUTE;
  return new Date(Math.max(byNotice, graceEnd(visit)));
}

/** H-268: 30 minutes after the client booked, never past the start; none for the professional's. */
function graceEnd({ startsAt, createdAt, createdBy }: BookedVisit): number {
  if (createdBy === AppointmentCreator.human) return 0;
  const end = createdAt.getTime() + BOOKING_GRACE_MINUTES * MS_PER_MINUTE;
  return Math.min(end, startsAt.getTime());
}

/** RF-44: inside the notice window the patient is handed to the professional instead. */
export function assertBefore(deadline: Date, now: Date): void {
  if (now > deadline) throw new AgendaFailure(AgendaError.tooLateToCancel);
}

/** The service's own cancellation policy or, without it, the clinic-wide one (H-80). */
async function hasWrittenPolicy(tx: Tx, serviceId: string): Promise<boolean> {
  const service = await tx.service.findUniqueOrThrow({
    where: { id: serviceId },
    select: { cancellationPolicy: true, tenantId: true },
  });
  if (service.cancellationPolicy?.trim()) return true;
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: service.tenantId },
    select: { businessProfile: true },
  });
  return Boolean(parseBusinessProfile(tenant.businessProfile).cancellationPolicy?.trim());
}

export async function assertBelowLimit(tx: Tx, { contactId, now }: BookRequest) {
  const count = await tx.appointment.count({
    where: { contactId, status: { in: LIVE }, startsAt: { gte: now } },
  });
  if (count >= MAX_FUTURE_APPOINTMENTS) throw new AgendaFailure(AgendaError.limitReached);
}

/** When the visit ends: one service duration per person, back to back (H-273). */
export function visitEnd(
  { startsAt, people = ONE_PERSON }: Pick<BookRequest, 'startsAt' | 'people'>,
  durationMinutes: number,
): Date {
  return new Date(startsAt.getTime() + durationMinutes * people * MS_PER_MINUTE);
}

interface OfferedCheck {
  scope: AgendaScope;
  req: BookRequest;
  /** One person's visit; `req.people` of them in a row (H-273). */
  durationMinutes: number;
  /** Who may take the slot, in order of preference (spec 05, "Agenda por profissional"). */
  candidates: readonly string[];
}

/**
 * The first candidate for whom the slot still comes out of `availableSlots` (rules, time off,
 * notice, other bookings). None: slot_taken when a booking holds it, else unavailable.
 */
async function offeredProfessional(
  tx: Tx,
  { scope, req, durationMinutes, candidates }: OfferedCheck,
): Promise<string> {
  for (const professionalId of candidates) {
    const slots = await slotsIn(tx, {
      professionalId,
      timezone: scope.timezone,
      durationMinutes,
      people: req.people,
      calendar: req.calendar,
      from: req.startsAt,
      to: new Date(req.startsAt.getTime() + ONE_MS),
      now: req.now,
      moving: req.moving,
    });
    if (slots.some((slot) => slot.start.getTime() === req.startsAt.getTime()))
      return professionalId;
  }
  const taken = await tx.appointment.count({
    where: {
      professionalId: { in: [...candidates] },
      status: { not: AppointmentStatus.cancelled },
      startsAt: { lt: visitEnd(req, durationMinutes) },
      endsAt: { gt: req.startsAt },
    },
  });
  throw new AgendaFailure(taken > 0 ? AgendaError.slotTaken : AgendaError.slotUnavailable);
}

/** Who takes the booking: the requested professional, else the first free performer (H-45). */
export async function professionalFor(
  tx: Tx,
  { scope, req, service }: { scope: AgendaScope; req: BookRequest; service: ServiceRow },
): Promise<string> {
  const candidates = await performersOf(tx, {
    serviceId: service.id,
    professionalId: req.professionalId,
  });
  if (candidates.length === 0) throw new AgendaFailure(AgendaError.professionalNotFound);
  const endsAt = visitEnd(req, service.durationMinutes);
  await assertNotHeld(tx, { ...req, endsAt });
  return offeredProfessional(tx, {
    scope,
    req,
    durationMinutes: service.durationMinutes,
    candidates: candidates.map((one) => one.id),
  });
}

interface ServiceRow {
  id: string;
  durationMinutes: number;
}

/** A live future appointment, of this contact when one is given (the panel moves anyone's). */
export function liveVisit(
  tx: Tx,
  { id, contactId, now }: { id: string; contactId?: string | undefined; now: Date },
) {
  return tx.appointment.findFirst({
    where: {
      id,
      ...(contactId ? { contactId } : {}),
      status: { in: LIVE },
      startsAt: { gte: now },
    },
  });
}

/** H-292: the contact's next live visit of a service, if any. */
export function upcomingVisit(
  tx: Tx,
  { contactId, serviceId, now }: { contactId: string; serviceId: string; now: Date },
) {
  return tx.appointment.findFirst({
    where: { contactId, serviceId, status: { in: LIVE }, startsAt: { gte: now } },
    orderBy: { startsAt: 'asc' },
    select: { id: true },
  });
}

/** The patient's live future appointment being moved. */
export async function ownedLive(tx: Tx, req: MoveRequest) {
  const { appointmentId: id, contactId, now } = req;
  const found = await liveVisit(tx, { id, contactId, now });
  if (!found) throw new AgendaFailure(AgendaError.appointmentNotFound);
  return found;
}
