import { pixCopyPaste } from './brcode.ts';
import type { PixReceiver } from './provider.ts';

// H-107 (spec 05, "Cobrança de sessão e pacote pela chave Pix"): the same static BR Code as the
// deposit, for a session or package price. Code written by us, never by the model.

const NOT_TXID = /[^A-Za-z0-9]/g;
const CENTS_PER_REAL = 100;
const DECIMALS = 2;

const brl = (cents: number) => `R$ ${(cents / CENTS_PER_REAL).toFixed(DECIMALS).replace('.', ',')}`;

export interface ChargeRequest {
  receiver: PixReceiver;
  amountCents: number;
  /** The charge id: the reference the payer sees on the statement. */
  chargeId: string;
}

export function sessionChargeCode({ receiver, amountCents, chargeId }: ChargeRequest): string {
  return pixCopyPaste({ ...receiver, amountCents, txid: chargeId.replace(NOT_TXID, '') });
}

/** The sentence that goes before the code (a message of its own follows with the code). */
export function sessionChargeText(input: { description: string; amountCents: number }): string {
  return `Segue o Pix de ${input.description}: ${brl(input.amountCents)}. O código vem na próxima mensagem. Depois de pagar, o profissional confirma o recebimento por aqui.`;
}
