import { toLocalIso } from '@app/core';
import { pixCharge } from '@app/agent';
import { DeliveryMode } from '../conversation/turn.ts';
import type { ToolContext } from './tools.ts';

// H-52 (spec 05, "Sinal via Pix"): when the service asks for a deposit, the feature is on and
// the professional saved a Pix key, the booking holds the slot and the Pix code goes to the
// patient in a message of its own, written by code (the model never copies it).

export { depositHold } from '@app/agent';

export const DEPOSIT_WAITING = 'aguardando';
export const DEPOSIT_PAID = 'pago';

const INSTRUCTION =
  'O horário fica reservado até expira_em, esperando o sinal. O código Pix copia e cola vai numa mensagem separada logo depois da sua; não escreva o código. Diga o valor, o prazo e que o profissional confirma o recebimento. Nunca diga que o pagamento foi recebido.';

/** What the tool adds after a held booking; sets the Pix code the turn sends after the answer. */
export async function depositOutput(context: ToolContext, appointmentId: string) {
  const { db, tenantId, timezone } = context;
  const charge = await pixCharge(db, { tenantId, appointmentId });
  if (!charge) return {};
  context.effects.pixCode = charge.code;
  return {
    sinal: {
      situacao_sinal: DEPOSIT_WAITING,
      valor_centavos: charge.amountCents,
      expira_em: toLocalIso(charge.expiresAt, timezone),
      ...(charge.settings.refundPolicy ? { devolucao: charge.settings.refundPolicy } : {}),
      instrucao: INSTRUCTION,
    },
  };
}

/** H-52: the Pix code goes alone after the answer; a draft carries it for the professional to see. */
export function withPixCode(
  text: string,
  { mode, code }: { mode: DeliveryMode; code: string | undefined },
) {
  if (!code) return { text };
  return mode === DeliveryMode.draft ? { text: `${text}\n\n${code}` } : { text, followUp: code };
}
