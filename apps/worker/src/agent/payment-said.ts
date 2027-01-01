import { VisitNotice } from '@app/agent';
import type { RespondInput, TurnReply } from '../conversation/turn-types.ts';
import { plain } from './turn-text.ts';

// H-310 (pilot): "Pix feito" stopped the assistant. Read by code, so the professional is always
// told; a false match costs one notice, and nobody is told the money arrived.

const PAID: readonly RegExp[] = [
  /\b(?:paguei|transferi)\b/,
  /\b(?:pix|pagamento|transferencia) (?:ta |foi |ja )?(?:feit|enviad|realizad|efetuad)[oa]\b/,
  /\b(?:fiz|mandei|enviei) (?:o |a |um |uma |seu |teu )?(?:pix|pagamento|transferencia|comprovante)\b/,
  /\b(?:ta|esta|ja) pago\b/,
];
const NOT_PAID = /\bnao (?:\w+ )?(?:paguei|transferi|fiz|mandei|enviei|ta pago|esta pago)\b/;

export function saysPaid(text: string): boolean {
  const said = plain(text);
  return PAID.some((one) => one.test(said)) && !NOT_PAID.test(said);
}

export const withPayment = (reply: TurnReply, { messages }: RespondInput): TurnReply =>
  !reply.visitNotice && saysPaid(messages.map(({ text }) => text ?? '').join('\n'))
    ? { ...reply, visitNotice: VisitNotice.paid }
    : reply;
