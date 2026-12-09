import { MS_PER_MINUTE, type Interval } from '@app/core';
import { AppointmentCreator, SlotOfferState } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import { AgendaError, AgendaFailure } from './types.ts';

// JOR-05 (H-131): an open waitlist offer holds its slot for 30 minutes against every other
// contact (assistant, booking link, panel). The trigger `appointments_respect_holds` is the
// guarantee; these functions give the same answer earlier, with the right message.

/** Serializes "is the slot free" (offer) with "is the slot held" (booking), per tenant. */
export async function lockSlotHolds(tx: Tx, tenantId: string): Promise<void> {
  await tx.$executeRaw`select lock_slot_holds(${tenantId}::uuid)`;
}

/** Offers past their time stop holding, before anything reads them (the sweep also expires them). */
export async function releaseExpiredOffers(tx: Tx, now: Date): Promise<void> {
  await tx.slotOffer.updateMany({
    where: { state: SlotOfferState.open, expiresAt: { lte: now } },
    data: { state: SlotOfferState.expired },
  });
}

export interface HeldSlot extends Interval {
  contactId: string;
  expiresAt: Date;
}

interface HoldQuery {
  from: Date;
  to: Date;
  now: Date;
  /** The contact looking: their own offer does not hold the slot against them. */
  exceptContactId?: string | undefined;
}

/** Slots under an open, unexpired offer of someone else, overlapping [from, to). */
export async function heldSlots(tx: Tx, query: HoldQuery): Promise<HeldSlot[]> {
  const offers = await tx.slotOffer.findMany({
    where: {
      state: SlotOfferState.open,
      expiresAt: { gt: query.now },
      startsAt: { lt: query.to },
      ...(query.exceptContactId ? { entry: { contactId: { not: query.exceptContactId } } } : {}),
    },
    select: {
      startsAt: true,
      expiresAt: true,
      entry: { select: { contactId: true, service: { select: { durationMinutes: true } } } },
    },
  });
  return offers
    .map((offer) => ({
      start: offer.startsAt,
      end: new Date(offer.startsAt.getTime() + offer.entry.service.durationMinutes * MS_PER_MINUTE),
      contactId: offer.entry.contactId,
      expiresAt: offer.expiresAt,
    }))
    .filter((held) => held.end > query.from);
}

interface BookingHold {
  contactId: string;
  startsAt: Date;
  endsAt: Date;
  now: Date;
  createdBy: AppointmentCreator;
  overrideHold?: boolean | undefined;
}

/**
 * In the booking's transaction: a slot held for someone else is refused. The panel hears
 * `slot_held` (it warns and may go on, H-131); the assistant and the link hear `slot_taken`.
 */
export async function assertNotHeld(tx: Tx, req: BookingHold): Promise<void> {
  await releaseExpiredOffers(tx, req.now);
  const held = await heldSlots(tx, {
    from: req.startsAt,
    to: req.endsAt,
    now: req.now,
    exceptContactId: req.contactId,
  });
  if (held.length === 0) return;
  if (req.overrideHold && req.createdBy === AppointmentCreator.human) {
    await tx.$executeRaw`select set_config('app.hold_override', 'on', true)`;
    return;
  }
  throw new AgendaFailure(
    req.createdBy === AppointmentCreator.human ? AgendaError.slotHeld : AgendaError.slotTaken,
  );
}
