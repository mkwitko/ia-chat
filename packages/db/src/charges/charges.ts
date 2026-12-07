import { SessionChargeKind, SessionChargeStatus } from '../../generated/prisma/enums.ts';
import { localDayRange } from '../agenda/day.ts';
import type { Tx } from '../index.ts';
import { registerPackage } from '../packages/register.ts';

// H-107 (spec 05): a Pix charge for a session or package, paid to the professional's own key.
// Only the professional's "Recebi" marks it paid (A-17); a paid package charge creates the
// client's package, and undoing the payment takes it away again while no session was used.

export const ChargeOutcome = {
  ok: 'ok',
  notFound: 'not_found',
  /** The payment cannot be undone: a session of the package it created was already used. */
  inUse: 'charge_in_use',
  /** Cancelled charges cannot be paid. */
  cancelled: 'charge_cancelled',
} as const;
export type ChargeOutcome = (typeof ChargeOutcome)[keyof typeof ChargeOutcome];

export interface NewCharge {
  tenantId: string;
  contactId: string;
  description: string;
  amountCents: number;
  /** Set: a package of this many sessions; absent: one session. */
  packageSessions?: number | undefined;
  appointmentId?: string | undefined;
}

export function createSessionCharge(tx: Tx, charge: NewCharge) {
  const { packageSessions, appointmentId, ...rest } = charge;
  return tx.sessionCharge.create({
    data: {
      ...rest,
      kind: packageSessions ? SessionChargeKind.package : SessionChargeKind.session,
      packageSessions: packageSessions ?? null,
      appointmentId: appointmentId ?? null,
    },
  });
}

/** Charges waiting for the professional's "Recebi", oldest first, with the client's name. */
export async function listPendingCharges(tx: Tx) {
  const rows = await tx.sessionCharge.findMany({
    where: { status: SessionChargeStatus.pending },
    orderBy: { createdAt: 'asc' },
    include: { contact: { select: { name: true, phoneE164: true } } },
  });
  return rows.map(({ contact, ...charge }) => ({
    ...charge,
    contactName: contact.name ?? contact.phoneE164,
  }));
}

export function pendingChargeCount(tx: Tx): Promise<number> {
  return tx.sessionCharge.count({ where: { status: SessionChargeStatus.pending } });
}

/** "Recebi": pending -> paid; a package charge creates the client's package (paid). */
export async function settleCharge(
  tx: Tx,
  { tenantId, chargeId, now }: { tenantId: string; chargeId: string; now: Date },
): Promise<ChargeOutcome> {
  const charge = await tx.sessionCharge.findUnique({ where: { id: chargeId } });
  if (!charge) return ChargeOutcome.notFound;
  if (charge.status === SessionChargeStatus.paid) return ChargeOutcome.ok;
  if (charge.status === SessionChargeStatus.cancelled) return ChargeOutcome.cancelled;
  const claimed = await tx.sessionCharge.updateMany({
    where: { id: chargeId, status: SessionChargeStatus.pending },
    data: { status: SessionChargeStatus.paid, paidAt: now },
  });
  if (claimed.count === 0) return ChargeOutcome.ok;
  if (charge.packageSessions === null) return ChargeOutcome.ok;
  const { timezone } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const created = await registerPackage(tx, {
    tenantId,
    contactId: charge.contactId,
    name: charge.description,
    sessions: charge.packageSessions,
    priceCents: charge.amountCents,
    purchasedOn: localDayRange(now, timezone).day,
    paid: true,
  });
  await tx.sessionCharge.update({
    where: { id: chargeId },
    data: { clientPackageId: created.id },
  });
  return ChargeOutcome.ok;
}

/** The undo of "Recebi" (a mistaken tap): paid -> pending, and the package it created goes away. */
export async function unsettleCharge(tx: Tx, chargeId: string): Promise<ChargeOutcome> {
  const charge = await tx.sessionCharge.findUnique({ where: { id: chargeId } });
  if (!charge) return ChargeOutcome.notFound;
  if (charge.status !== SessionChargeStatus.paid) return ChargeOutcome.ok;
  if (charge.clientPackageId) {
    const used = await tx.packageEntry.count({ where: { packageId: charge.clientPackageId } });
    if (used > 0) return ChargeOutcome.inUse;
  }
  await tx.sessionCharge.update({
    where: { id: chargeId },
    data: { status: SessionChargeStatus.pending, paidAt: null, clientPackageId: null },
  });
  if (charge.clientPackageId)
    await tx.clientPackage.delete({ where: { id: charge.clientPackageId } });
  return ChargeOutcome.ok;
}

export async function cancelCharge(tx: Tx, chargeId: string): Promise<ChargeOutcome> {
  const { count } = await tx.sessionCharge.updateMany({
    where: { id: chargeId, status: SessionChargeStatus.pending },
    data: { status: SessionChargeStatus.cancelled },
  });
  if (count > 0) return ChargeOutcome.ok;
  return (await tx.sessionCharge.findUnique({ where: { id: chargeId } }))
    ? ChargeOutcome.inUse
    : ChargeOutcome.notFound;
}
