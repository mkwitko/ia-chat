import {
  Feature,
  MS_PER_MINUTE,
  DepositMethod,
  PrepaymentMode,
  manualPixProvider,
  toLocalIso,
  type PricedService,
} from '@app/core';
import {
  featureEnabled,
  loadPrepaymentSettings,
  pendingDepositOf,
  prepaymentOf,
  type DepositHold,
} from '@app/db';
import type { ToolContext } from './tools.ts';

// H-52, H-85 (spec 05, "Sinal via Pix"): the professional's rule decides whether the booking
// charges ahead (deposit or full price, from the catalog price) and whether the slot waits for
// the money. The Pix code goes to the patient in a message of its own, written by code.

export const DEPOSIT_WAITING = 'aguardando';
export const DEPOSIT_PAID = 'pago';

const Kind = { deposit: 'sinal', full: 'valor_total' } as const;

const HELD =
  'O horário fica reservado até expira_em, esperando o pagamento. O código Pix copia e cola vai numa mensagem separada logo depois da sua; não escreva o código. Diga o valor, o prazo e que o profissional confirma o recebimento. Nunca diga que o pagamento foi recebido.';
const OPTIONAL =
  'O horário está agendado. O pagamento antecipado é opcional: o código Pix copia e cola vai numa mensagem separada logo depois da sua; não escreva o código. Diga o valor e que o profissional confirma o recebimento. Nunca diga que o pagamento foi recebido.';

/** The hold for this booking, or undefined when nothing is charged ahead. */
export async function depositHold(
  context: ToolContext,
  service: PricedService,
): Promise<DepositHold | undefined> {
  const { db, tenantId, now } = context;
  if (!(await featureEnabled(db, tenantId, Feature.pixDeposit))) return undefined;
  const settings = await db.withTenant(tenantId, (tx) => loadPrepaymentSettings(tx, tenantId));
  const due = prepaymentOf(settings, service);
  if (!due) return undefined;
  const expiresAt = due.required ? new Date(now.getTime() + due.holdMinutes * MS_PER_MINUTE) : null;
  return { amountCents: due.amountCents, expiresAt };
}

/** What the tool adds after a booking that charges ahead; sets the Pix code the turn sends. */
export async function depositOutput(context: ToolContext, appointmentId: string) {
  const { db, tenantId, timezone } = context;
  const { payment, settings } = await db.withTenant(tenantId, async (tx) => ({
    payment: await pendingDepositOf(tx, appointmentId),
    settings: await loadPrepaymentSettings(tx, tenantId),
  }));
  if (!payment || !settings) return {};
  const provider = manualPixProvider({
    key: settings.pixKey,
    receiverName: settings.receiverName,
    city: settings.city,
  });
  const charge = await provider.createCharge({
    amountCents: payment.amountCents,
    reference: payment.id,
    method: DepositMethod.pix,
    expiresAt: payment.expiresAt,
  });
  context.effects.pixCode = charge.copyPaste;
  const held = payment.expiresAt !== null;
  return {
    sinal: {
      situacao_sinal: DEPOSIT_WAITING,
      tipo: settings.mode === PrepaymentMode.full ? Kind.full : Kind.deposit,
      valor_centavos: payment.amountCents,
      obrigatorio: held,
      ...(payment.expiresAt ? { expira_em: toLocalIso(payment.expiresAt, timezone) } : {}),
      ...(settings.refundPolicy ? { devolucao: settings.refundPolicy } : {}),
      instrucao: held ? HELD : OPTIONAL,
    },
  };
}
