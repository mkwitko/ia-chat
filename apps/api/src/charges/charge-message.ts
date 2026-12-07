import { sessionChargeCode, sessionChargeText } from '@app/core';
import type { Tx } from '@app/db';

// H-107: the two messages of a charge, written by code from the professional's own Pix key:
// a sentence, then the copia e cola alone (so it can be copied with one touch).

export interface ChargeMessages {
  text: string;
  code: string;
}

/** Null when the professional has not saved a Pix key yet. */
export async function chargeMessages(
  tx: Tx,
  charge: { id: string; tenantId: string; description: string; amountCents: number },
): Promise<ChargeMessages | null> {
  const settings = await tx.depositSettings.findUnique({ where: { tenantId: charge.tenantId } });
  if (!settings) return null;
  const { pixKey: key, receiverName, city } = settings;
  return {
    text: sessionChargeText(charge),
    code: sessionChargeCode({
      receiver: { key, receiverName, city },
      amountCents: charge.amountCents,
      chargeId: charge.id,
    }),
  };
}
