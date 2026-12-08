import type { DepositConfirmation } from '@app/core';
import { PaymentStatus, ReadingState } from '../../generated/prisma/enums.ts';
import type { Db, Tx } from '../index.ts';
import { scheduleMessages } from '../reminders/schedule.ts';

// Spec 05, "Sinal via Pix": the one way a deposit becomes paid. The professional's tap (manual
// Pix, H-52) and a provider webhook (H-85, signature already checked) both land here.

export const DepositOutcome = {
  confirmed: 'confirmed',
  notFound: 'not_found',
  expired: 'deposit_expired',
  /** H-85: the provider reported another amount; nothing changes and the professional checks. */
  amountMismatch: 'amount_mismatch',
} as const;
export type DepositOutcome = (typeof DepositOutcome)[keyof typeof DepositOutcome];

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

type Found = NonNullable<Awaited<ReturnType<typeof findPayment>>>;

function findPayment(tx: Tx, paymentId: string) {
  return tx.payment.findUnique({ where: { id: paymentId }, include: { appointment: true } });
}

/** pending -> paid, once; a held booking starts its confirmation and reminders from here. */
async function markPaid(tx: Tx, input: { payment: Found; paidAt: Date; now: Date }) {
  const { payment, paidAt, now } = input;
  if (payment.status === PaymentStatus.paid) return DepositOutcome.confirmed;
  const claimed = await tx.payment.updateMany({
    where: { id: payment.id, status: PaymentStatus.pending },
    data: { status: PaymentStatus.paid, paidAt },
  });
  if (claimed.count === 0 || !payment.appointment) return DepositOutcome.expired;
  await tx.imageReading.updateMany({
    where: { paymentId: payment.id, state: ReadingState.suggested },
    data: { state: ReadingState.accepted },
  });
  // H-85: an optional prepayment (no deadline) was confirmed and reminded at booking already.
  if (payment.expiresAt)
    await scheduleMessages(tx, {
      tenantId: payment.tenantId,
      appointment: payment.appointment,
      now,
    });
  return DepositOutcome.confirmed;
}

/**
 * The professional's one tap: the money is in their account. A-17: a receipt image proves
 * nothing, so with manual Pix only this marks a deposit paid.
 */
export function confirmDeposit(
  db: Db,
  req: { tenantId: string; paymentId: string; now: Date },
): Promise<DepositOutcome> {
  return db.withTenant(req.tenantId, async (tx) => {
    const payment = await findPayment(tx, req.paymentId);
    if (!payment?.appointment) return DepositOutcome.notFound;
    return markPaid(tx, { payment, paidAt: req.now, now: req.now });
  });
}

/**
 * H-85: a provider confirmed the payment (webhook, signature checked by the caller). Matched by
 * our reference (the payment id), idempotent, and only when the amount is the one we charged.
 */
export function confirmDepositByReference(
  db: Db,
  req: { tenantId: string; confirmation: DepositConfirmation; now: Date },
): Promise<DepositOutcome> {
  const { reference, amountCents, paidAt } = req.confirmation;
  if (!UUID.test(reference)) return Promise.resolve(DepositOutcome.notFound);
  return db.withTenant(req.tenantId, async (tx) => {
    const payment = await findPayment(tx, reference);
    if (!payment?.appointment) return DepositOutcome.notFound;
    if (payment.amountCents !== amountCents) return DepositOutcome.amountMismatch;
    return markPaid(tx, { payment, paidAt, now: req.now });
  });
}
