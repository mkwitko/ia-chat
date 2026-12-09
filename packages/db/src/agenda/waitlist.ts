import {
  AppointmentStatus,
  SlotOfferState,
  WaitlistStatus,
  type DayPeriod,
} from '../../generated/prisma/enums.ts';
import type { Db, Tx } from '../index.ts';
import { turnStillCurrent, type TurnRef } from '../conversation/send-lock.ts';

// M-09 (spec 05, "Lista de espera"): the client's request and what closes it. The offers sent
// from it live in slot-offers.ts; booking goes through bookAppointment like any other.

export interface JoinRequest {
  tenantId: string;
  contactId: string;
  serviceId: string;
  windowStart: Date;
  windowEnd: Date;
  /** H-131: the periods and weekdays (0 = Sunday) the client accepts; empty means any. */
  periods?: readonly DayPeriod[] | undefined;
  weekdays?: readonly number[] | undefined;
  turn?: TurnRef | undefined;
}

/** One waiting entry per client and service: asking again moves the window (partial unique index). */
export async function joinWaitlist(db: Db, req: JoinRequest) {
  const { tenantId, contactId, serviceId } = req;
  const terms = {
    windowStart: req.windowStart,
    windowEnd: req.windowEnd,
    periods: [...(req.periods ?? [])],
    weekdays: [...(req.weekdays ?? [])],
  };
  return db.withTenant(tenantId, async (tx) => {
    // null: the conversation moved on before the commit (assistant turn only).
    if (req.turn && !(await turnStillCurrent(tx, req.turn))) return null;
    const current = await tx.slotWaitlistEntry.findFirst({
      where: { contactId, serviceId, status: WaitlistStatus.waiting },
    });
    if (current)
      return tx.slotWaitlistEntry.update({
        where: { id: current.id },
        data: terms,
      });
    return tx.slotWaitlistEntry.create({ data: { tenantId, contactId, serviceId, ...terms } });
  });
}

/** H-171: the owner edits the periods and weekdays (0 = Sunday) an entry accepts; empty means any. */
export async function updateWaitlistPreferences(
  tx: Tx,
  id: string,
  accepts: { periods: readonly DayPeriod[]; weekdays: readonly number[] },
): Promise<boolean> {
  const { count } = await tx.slotWaitlistEntry.updateMany({
    where: { id, status: WaitlistStatus.waiting },
    data: { periods: [...accepts.periods], weekdays: [...accepts.weekdays] },
  });
  return count > 0;
}

/** The owner takes a client off the list (panel). */
export async function removeWaitlistEntry(tx: Tx, id: string): Promise<boolean> {
  const { count } = await tx.slotWaitlistEntry.updateMany({
    where: { id, status: WaitlistStatus.waiting },
    data: { status: WaitlistStatus.removed },
  });
  await tx.slotOffer.updateMany({
    where: { entryId: id, state: SlotOfferState.open },
    data: { state: SlotOfferState.expired },
  });
  return count > 0;
}

/**
 * Waiting entries whose window touches [start, end), first come first (the order offers follow,
 * H-131), with the offer each one holds now: what the Agenda shows per day.
 */
export function waitlistBetween(tx: Tx, { start, end }: { start: Date; end: Date }) {
  return tx.slotWaitlistEntry.findMany({
    where: { status: WaitlistStatus.waiting, windowStart: { lt: end }, windowEnd: { gt: start } },
    orderBy: { createdAt: 'asc' },
    include: {
      service: true,
      contact: true,
      offers: {
        where: { state: SlotOfferState.open },
        select: { startsAt: true, expiresAt: true },
      },
    },
  });
}

interface Booked {
  contactId: string;
  serviceId: string;
  startsAt: Date;
}

/** In the booking's transaction: a slot inside the client's window closes the request. */
export async function settleWaitlist(tx: Tx, { contactId, serviceId, startsAt }: Booked) {
  await tx.slotOffer.updateMany({
    where: { startsAt, state: SlotOfferState.open, entry: { contactId } },
    data: { state: SlotOfferState.accepted },
  });
  await tx.slotWaitlistEntry.updateMany({
    where: {
      contactId,
      serviceId,
      status: WaitlistStatus.waiting,
      windowStart: { lte: startsAt },
      windowEnd: { gt: startsAt },
    },
    data: { status: WaitlistStatus.booked },
  });
}

/**
 * Metric 8: a client who cancelled an upcoming appointment and books again is rebooking it.
 * ponytail: a cancel by the owner counts too (same client coming back); per-cause tracking if asked.
 */
export async function rebookSource(tx: Tx, { contactId, now }: { contactId: string; now: Date }) {
  const found = await tx.appointment.findFirst({
    where: {
      contactId,
      status: AppointmentStatus.cancelled,
      startsAt: { gt: now },
      rescheduledTo: { is: null },
    },
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  });
  return found?.id ?? null;
}
