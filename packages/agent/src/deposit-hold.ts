import { Feature, MS_PER_MINUTE, manualPixProvider } from '@app/core';
import { featureEnabled, pendingDepositOf, type Db, type DepositHold } from '@app/db';

// H-52 (spec 05, "Sinal via Pix"): when the service asks for a deposit, the feature is on and
// the professional saved a Pix key, the booking holds the slot and the Pix code is made by code.

interface HoldScope {
  db: Db;
  tenantId: string;
  now: Date;
}

/** The hold for this booking, or undefined when no deposit applies. */
export async function depositHold(
  { db, tenantId, now }: HoldScope,
  service: { depositCents: number | null },
): Promise<DepositHold | undefined> {
  if (!service.depositCents) return undefined;
  if (!(await featureEnabled(db, tenantId, Feature.pixDeposit))) return undefined;
  const settings = await db.withTenant(tenantId, (tx) =>
    tx.depositSettings.findUnique({ where: { tenantId } }),
  );
  if (!settings) return undefined;
  const expiresAt = new Date(now.getTime() + settings.holdMinutes * MS_PER_MINUTE);
  return { amountCents: service.depositCents, expiresAt };
}

interface PixTarget {
  tenantId: string;
  appointmentId: string;
}

/** The pending deposit of an appointment with its Pix "copia e cola"; undefined when none. */
export async function pixCharge(db: Db, { tenantId, appointmentId }: PixTarget) {
  const found = await db.withTenant(tenantId, async (tx) => ({
    payment: await pendingDepositOf(tx, appointmentId),
    settings: await tx.depositSettings.findUnique({ where: { tenantId } }),
  }));
  const { payment, settings } = found;
  if (!payment?.expiresAt || !settings) return undefined;
  const provider = manualPixProvider({
    key: settings.pixKey,
    receiverName: settings.receiverName,
    city: settings.city,
  });
  const charge = await provider.createCharge({
    amountCents: payment.amountCents,
    reference: payment.id,
  });
  return {
    amountCents: payment.amountCents,
    expiresAt: payment.expiresAt,
    settings,
    code: charge.copyPaste,
  };
}
