import { personalSuggested, type Db } from '@app/db';
import type { RespondInput } from '../conversation/turn-types.ts';
import { plain } from './turn-text.ts';

// H-302 (pilot, 30/12/2026): a sales robot said goodbye nine times and got nine goodbyes back. Who
// already looks like a personal contact or a robot (H-270) gets no answer to a bare goodbye; any
// question or request still does. Nobody is silenced: the control does not change.

const CLOSING: readonly RegExp[] = [
  /\b(?:obrigad[oa]|agradeco|valeu|gratidao|tchau|disposicao)\b/,
  /\bate (?:mais|logo|breve)\b/,
  /\b(?:bom dia|otimo dia|(?:boa|otima) (?:tarde|noite|semana))\b/,
  /\bsem problemas?\b/,
  /\b(?:estou|estarei) (?:por )?aqui\b/,
  /\b(?:(?:so|pode) (?:me )?chamar|contar comigo)\b/,
];
const REQUEST =
  /\?|\b(?:marcar|remarcar|desmarcar|agendar|cancelar|horarios?|consulta|sessao|atendimento|valor|preco|quanto|endereco|pix|dor|dores)\b/;
const SENTENCES = /[.!\n]+/;

export function onlyFarewell(text: string): boolean {
  if (REQUEST.test(plain(text))) return false;
  const sentences = text.split(SENTENCES).map(plain).filter(Boolean);
  return (
    sentences.length > 0 && sentences.every((one) => CLOSING.some((closing) => closing.test(one)))
  );
}

export async function farewellToSkip(
  { db }: { db: Db },
  { tenantId, conversationId, messages }: RespondInput,
): Promise<boolean> {
  if (!onlyFarewell(messages.map(({ text }) => text ?? '').join('\n'))) return false;
  return db.withTenant(tenantId, (tx) => personalSuggested(tx, conversationId));
}
