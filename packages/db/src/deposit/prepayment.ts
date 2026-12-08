import { prepaymentCents, type PricedService } from '@app/core';
import type { Tx } from '../index.ts';

// H-85: what this tenant charges ahead for a service, from the professional's settings and the
// catalog price. No settings row = nothing charged (the H-52 default).

export interface Prepayment {
  amountCents: number;
  /** The slot waits for the money (held, released at the deadline). */
  required: boolean;
  holdMinutes: number;
}

export type PrepaymentSettings = NonNullable<Awaited<ReturnType<typeof loadPrepaymentSettings>>>;

export function loadPrepaymentSettings(tx: Tx, tenantId: string) {
  return tx.depositSettings.findUnique({ where: { tenantId } });
}

export function prepaymentOf(
  settings: PrepaymentSettings | null,
  service: PricedService,
): Prepayment | null {
  if (!settings) return null;
  const amountCents = prepaymentCents(settings, service);
  if (!amountCents) return null;
  return { amountCents, required: settings.required, holdMinutes: settings.holdMinutes };
}

/** H-83: a service whose slot waits for a payment is booked on WhatsApp, where the code goes. */
export async function requiresPrepayment(
  tx: Tx,
  input: { tenantId: string; service: PricedService },
): Promise<boolean> {
  const settings = await loadPrepaymentSettings(tx, input.tenantId);
  return prepaymentOf(settings, input.service)?.required ?? false;
}
