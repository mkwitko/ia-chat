import { PIX_MANUAL } from '@app/core';
import { PaymentStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// H-52 (spec 05, "Sinal via Pix"): a booking with a deposit holds the slot as a live appointment
// plus a pending payment with a deadline. "Held" is that pair: no confirmation or reminder goes
// out until the professional confirms the money arrived; past the deadline the sweep releases it.

/**
 * A new deposit, or one carried from the appointment a reschedule replaces. H-85: a null
 * `expiresAt` (or `holdsSlot: false`) is an optional prepayment: the booking is confirmed and
 * reminded as usual, and nothing is released if it is never paid.
 */
export type DepositHold =
  | { amountCents: number; expiresAt: Date | null; provider?: string }
  | { paymentId: string; holdsSlot: boolean };

/** Whether this booking waits for the money before its confirmation and reminders go out. */
export const holdsSlot = (hold: DepositHold | undefined): boolean =>
  hold !== undefined && ('paymentId' in hold ? hold.holdsSlot : hold.expiresAt !== null);

export async function holdDeposit(
  tx: Tx,
  input: { tenantId: string; appointmentId: string; hold: DepositHold },
): Promise<void> {
  const { tenantId, appointmentId, hold } = input;
  if ('paymentId' in hold) {
    await tx.payment.update({ where: { id: hold.paymentId }, data: { appointmentId } });
    return;
  }
  await tx.payment.create({
    data: {
      tenantId,
      appointmentId,
      amountCents: hold.amountCents,
      provider: hold.provider ?? PIX_MANUAL,
      expiresAt: hold.expiresAt,
    },
  });
}

export function pendingDepositOf(tx: Tx, appointmentId: string) {
  return tx.payment.findFirst({ where: { appointmentId, status: PaymentStatus.pending } });
}

/** H-60: a confirmed deposit stays with the client's booking when it moves to a new slot. */
export async function followPaidDeposit(tx: Tx, move: { from: string; to: string }): Promise<void> {
  await tx.payment.updateMany({
    where: { appointmentId: move.from, status: PaymentStatus.paid },
    data: { appointmentId: move.to },
  });
}

/** A cancelled appointment leaves no deposit waiting. */
export async function dropDeposit(tx: Tx, appointmentId: string): Promise<void> {
  await tx.payment.updateMany({
    where: { appointmentId, status: PaymentStatus.pending },
    data: { status: PaymentStatus.expired },
  });
}

export interface ExpiredDeposit {
  paymentId: string;
  appointmentId: string;
  contactId: string;
  startsAt: Date;
}

/** Claims the deposits past their deadline (pending -> expired); the caller frees each slot. */
export async function claimExpiredDeposits(tx: Tx, now: Date): Promise<ExpiredDeposit[]> {
  const due = await tx.payment.findMany({
    where: { status: PaymentStatus.pending, expiresAt: { lte: now } },
    include: { appointment: true },
  });
  const claimed: ExpiredDeposit[] = [];
  for (const payment of due) {
    const { count } = await tx.payment.updateMany({
      where: { id: payment.id, status: PaymentStatus.pending },
      data: { status: PaymentStatus.expired },
    });
    if (count === 0 || !payment.appointment) continue;
    const { id, contactId, startsAt } = payment.appointment;
    claimed.push({ paymentId: payment.id, appointmentId: id, contactId, startsAt });
  }
  return claimed;
}

/** Pending deposits the professional has not heard about yet; marks them told. */
export async function claimUnnotifiedDeposits(tx: Tx, now: Date): Promise<string[]> {
  const rows = await tx.payment.findMany({
    where: {
      status: PaymentStatus.pending,
      notifiedAt: null,
      // H-85: an optional prepayment has no deadline and still waits for the professional.
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: { id: true },
  });
  await tx.payment.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data: { notifiedAt: now },
  });
  return rows.map((row) => row.id);
}

/** The panel list (Sinais): pending deposits, soonest deadline first. Amounts in cents. */
export function listPendingDeposits(tx: Tx) {
  return tx.payment.findMany({
    where: { status: PaymentStatus.pending, appointmentId: { not: null } },
    orderBy: { expiresAt: 'asc' },
    select: {
      id: true,
      amountCents: true,
      expiresAt: true,
      appointment: {
        select: {
          startsAt: true,
          contactId: true,
          service: { select: { name: true } },
          contact: { select: { name: true, phoneE164: true } },
        },
      },
    },
  });
}
