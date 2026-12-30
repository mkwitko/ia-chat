import {
  AppointmentCreator,
  AppointmentStatus,
  CalendarSyncState,
  ChatRescheduleOutcome,
} from '../../generated/prisma/enums.ts';
import type { Appointment } from '../../generated/prisma/client.ts';
import type { Db, Tx } from '../index.ts';
import { finishBook, removeEvent } from '../calendar/sync.ts';
import type { Calendars } from '../calendar/link.ts';
import { cancelPendingMessages } from '../reminders/schedule.ts';
import { afterBook } from './appointments.ts';
import { LIVE } from './guards.ts';
import { lockKey, synced } from './turn-write.ts';
import { toView } from './view.ts';
import { isSlotConflict } from './types.ts';

// H-227 (owner, 22/12/2026: the assistant as autonomous as possible): the professional agreed a
// new time in the chat and the appointment follows. The professional's own word: no availability,
// grid or notice rules (like H-224 and H-225), only the exclusion constraint. Every move is a row,
// so the panel can show it and undo it. Google follows like any panel move.

const LOCK_PREFIX = 'chat-move:';
const KEY_PREFIX = 'chat:';

export interface ChatMove {
  tenantId: string;
  contactId: string;
  appointmentId: string;
  startsAt: Date;
  now: Date;
  calendar?: Calendars | undefined;
}

type Moved = Appointment & { service: { name: string } };

export type RelocateResult =
  { ok: true; old: Appointment; created: Moved } | { ok: false; conflict: boolean };

type Record = (tx: Tx, moved: { old: Appointment; created: Appointment }) => Promise<void>;

/** Moves a live future appointment, keeping its length; `record` runs in the same transaction. */
export async function relocateAppointment(
  db: Db,
  req: ChatMove,
  record: Record,
): Promise<RelocateResult> {
  let result: RelocateResult;
  try {
    result = await db.withTenant(
      req.tenantId,
      synced(req, (tx) => relocateIn(tx, req, record)),
    );
  } catch (error) {
    if (isSlotConflict(error)) return { ok: false, conflict: true };
    throw error;
  }
  if (!result.ok) return result;
  // Google after the commit, like rescheduleAppointment: a failed write is retried by JOR-01.
  await finishBook(db, req.calendar, { view: toView(result.created), tenantId: req.tenantId });
  await removeEvent(db, req.calendar, { tenantId: req.tenantId, appointmentId: result.old.id });
  return result;
}

async function relocateIn(tx: Tx, req: ChatMove, record: Record): Promise<RelocateResult> {
  await lockKey(tx, `${LOCK_PREFIX}${req.appointmentId}`);
  const old = await tx.appointment.findFirst({
    where: {
      id: req.appointmentId,
      contactId: req.contactId,
      status: { in: LIVE },
      startsAt: { gte: req.now },
    },
  });
  const pointless = req.startsAt <= req.now || old?.startsAt.getTime() === req.startsAt.getTime();
  if (!old || pointless) return { ok: false, conflict: false };
  await tx.appointment.update({
    where: { id: old.id },
    data: { status: AppointmentStatus.cancelled },
  });
  await cancelPendingMessages(tx, old.id);
  const created = await tx.appointment.create({
    data: movedRow(old, req),
    include: { service: true },
  });
  const booking = { ...req, serviceId: old.serviceId, key: `${KEY_PREFIX}${created.id}` };
  await afterBook(tx, { ...booking, createdBy: AppointmentCreator.human, inChat: true }, created);
  await record(tx, { old, created });
  return { ok: true, old, created };
}

/** Same professional, service, place and length; only the time changes. */
function movedRow(old: Appointment, req: ChatMove) {
  const length = old.endsAt.getTime() - old.startsAt.getTime();
  return {
    tenantId: req.tenantId,
    professionalId: old.professionalId,
    contactId: old.contactId,
    serviceId: old.serviceId,
    locationId: old.locationId,
    startsAt: req.startsAt,
    endsAt: new Date(req.startsAt.getTime() + length),
    createdBy: AppointmentCreator.human,
    attendeeName: old.attendeeName,
    people: old.people,
    calendarSync: req.calendar?.(old.professionalId)
      ? CalendarSyncState.failed
      : CalendarSyncState.none,
    rescheduledFromId: old.id,
  };
}

export interface ChatMoveRequest extends ChatMove {
  conversationId: string;
}

/** Applies the move the chat agreed and records it ("moved" or, on a collision, "failed"). */
export async function moveFromChat(
  db: Db,
  req: ChatMoveRequest,
): Promise<ChatRescheduleOutcome | null> {
  const row = (old: Appointment) => ({
    tenantId: req.tenantId,
    conversationId: req.conversationId,
    contactId: req.contactId,
    fromAppointmentId: old.id,
    fromStartsAt: old.startsAt,
    toStartsAt: req.startsAt,
  });
  const result = await relocateAppointment(db, req, async (tx, { old, created }) => {
    await tx.chatReschedule.create({
      data: { ...row(old), toAppointmentId: created.id, outcome: ChatRescheduleOutcome.moved },
    });
  });
  if (result.ok) return ChatRescheduleOutcome.moved;
  if (!result.conflict) return null;
  await db.withTenant(req.tenantId, async (tx) => {
    const old = await tx.appointment.findUniqueOrThrow({ where: { id: req.appointmentId } });
    await tx.chatReschedule.create({
      data: { ...row(old), outcome: ChatRescheduleOutcome.failed },
    });
  });
  return ChatRescheduleOutcome.failed;
}
