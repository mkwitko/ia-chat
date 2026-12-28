import { MS_PER_MINUTE } from '@app/core';
import {
  AppointmentCreator,
  CalendarSyncState,
  ChatRescheduleOutcome,
} from '../../generated/prisma/enums.ts';
import type { Appointment, Service } from '../../generated/prisma/client.ts';
import { externalBusyOf, type Calendars } from '../calendar/link.ts';
import { finishBook } from '../calendar/sync.ts';
import type { Db, Tx } from '../index.ts';
import { afterBook } from './appointments.ts';
import { loadScope } from './availability.ts';
import { LIVE } from './guards.ts';
import { assertNotHeld } from './holds.ts';
import { performersOf } from './professionals.ts';
import { lockKey, synced } from './turn-write.ts';
import { AgendaFailure, isSlotConflict } from './types.ts';
import { toView } from './view.ts';
import { rebookSource, settleWaitlist } from './waitlist.ts';

// H-265 (owner, 26/12/2026): the professional and someone with no visit booked agreed a day and a
// time in the chat; the visit is created. The professional's own word: no working hours, grid or
// notice rules, but a time taken here, held or busy in Google is refused and they are told.

const LOCK_PREFIX = 'chat-book:';
const KEY_PREFIX = 'chat:';

export interface ChatBookRequest {
  tenantId: string;
  conversationId: string;
  contactId: string;
  startsAt: Date;
  /** H-275: who is attended when it is not the contact. Name only. */
  attendeeName?: string | undefined;
  now: Date;
  calendar?: Calendars | undefined;
}

interface Slot {
  service: Service;
  professionalId: string;
  endsAt: Date;
}

/** `moved` (booked), `failed` (time taken) or null: already booked, or no way to tell the service. */
export async function bookFromChat(
  db: Db,
  req: ChatBookRequest,
): Promise<ChatRescheduleOutcome | null> {
  const slot = await db.withTenant(req.tenantId, (tx) => slotFor(tx, req));
  if (!slot) return null;
  const range = { from: req.startsAt, to: slot.endsAt };
  const busy = await externalBusyOf(req.calendar?.(slot.professionalId), range);
  if (busy.length > 0) return recordFailed(db, req);
  let created: Awaited<ReturnType<typeof bookIn>>;
  try {
    created = await db.withTenant(
      req.tenantId,
      synced(req, (tx) => bookIn(tx, req, slot)),
    );
  } catch (error) {
    if (isSlotConflict(error) || error instanceof AgendaFailure) return recordFailed(db, req);
    throw error;
  }
  if (!created) return null;
  // Google after the commit: a failed write is retried by JOR-01.
  await finishBook(db, req.calendar, { view: toView(created), tenantId: req.tenantId });
  return ChatRescheduleOutcome.moved;
}

/** The service of the person's last visit, or the clinic's only one; none when unsure. */
// ponytail: a clinic with several services and a new patient books nothing; let the model pick
// from the list when such a client exists (the pilot has one service).
async function slotFor(tx: Tx, req: ChatBookRequest): Promise<Slot | null> {
  const last = await tx.appointment.findFirst({
    where: { contactId: req.contactId, service: { active: true } },
    orderBy: { startsAt: 'desc' },
    include: { service: true },
  });
  const active = await tx.service.findMany({ where: { active: true } });
  const service = last?.service ?? (active.length === 1 ? active[0] : undefined);
  if (!service) return null;
  const performers = await performersOf(tx, { serviceId: service.id });
  const performer = performers.find((one) => one.id === last?.professionalId) ?? performers[0];
  if (!performer) return null;
  const endsAt = new Date(req.startsAt.getTime() + service.durationMinutes * MS_PER_MINUTE);
  return { service, professionalId: performer.id, endsAt };
}

async function bookIn(
  tx: Tx,
  req: ChatBookRequest,
  slot: Slot,
): Promise<(Appointment & { service: Service }) | null> {
  await lockKey(tx, `${LOCK_PREFIX}${req.contactId}`);
  const live = await tx.appointment.count({
    where: { contactId: req.contactId, status: { in: LIVE }, startsAt: { gt: req.now } },
  });
  if (live > 0) return null;
  const { service, professionalId, endsAt } = slot;
  const createdBy = AppointmentCreator.human;
  const booking = { ...req, serviceId: service.id, professionalId, createdBy, endsAt };
  await assertNotHeld(tx, booking);
  const { locationId } = await loadScope(tx);
  const created = await tx.appointment.create({
    data: {
      tenantId: req.tenantId,
      professionalId,
      contactId: req.contactId,
      serviceId: service.id,
      locationId,
      startsAt: req.startsAt,
      endsAt,
      createdBy,
      attendeeName: req.attendeeName ?? null,
      calendarSync: req.calendar?.(professionalId)
        ? CalendarSyncState.failed
        : CalendarSyncState.none,
      rescheduledFromId: await rebookSource(tx, req),
    },
    include: { service: true },
  });
  await settleWaitlist(tx, booking);
  await afterBook(tx, { ...booking, key: `${KEY_PREFIX}${created.id}`, inChat: true }, created);
  await tx.chatReschedule.create({
    data: { ...row(req), toAppointmentId: created.id, outcome: ChatRescheduleOutcome.moved },
  });
  return created;
}

const row = ({ tenantId, conversationId, contactId, startsAt }: ChatBookRequest) => ({
  tenantId,
  conversationId,
  contactId,
  toStartsAt: startsAt,
});

async function recordFailed(db: Db, req: ChatBookRequest): Promise<ChatRescheduleOutcome> {
  const outcome = ChatRescheduleOutcome.failed;
  await db.withTenant(req.tenantId, (tx) =>
    tx.chatReschedule.create({ data: { ...row(req), outcome } }),
  );
  return outcome;
}
