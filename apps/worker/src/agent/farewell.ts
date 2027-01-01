import { personalSuggested, type Db } from '@app/db';
import type { RespondInput } from '../conversation/turn-types.ts';
import { plain, recentSaid, repliesBefore, turnMessages } from './turn-text.ts';

// H-302 (pilot, 30/12/2026): a sales robot said goodbye nine times and got nine goodbyes back. Who
// already looks like a personal contact or a robot (H-270) gets no answer to a bare goodbye; any
// question or request still does. H-311: for everybody, one goodbye is answered and its echoes
// ("blz", "grato", "pra nós") are not. Nobody is silenced: the control does not change.

const CLOSING: readonly RegExp[] = [
  /\b(?:obrigad[oa]|agradeco|valeu|gratidao|tchau|disposicao)\b/,
  /\bate (?:mais|logo|breve)\b/,
  /\b(?:bom dia|otimo dia|(?:boa|otima) (?:tarde|noite|semana))\b/,
  /\bsem problemas?\b/,
  /\b(?:estou|estarei) (?:por )?aqui\b/,
  /\b(?:(?:so|pode) (?:me )?chamar|contar comigo)\b/,
];
/** The assistant's own goodbyes, besides the ones above. */
const REPLY_CLOSING = [
  ...CLOSING,
  /\b(?:por nada|de nada|imagina|boa sorte|igualmente|feliz ano)\b/,
];
const REQUEST =
  /\?|\b(?:marcar|remarcar|desmarcar|agendar|cancelar|horarios?|consulta|sessao|atendimento|valor|preco|quanto|endereco|pix|dor|dores)\b/;
const SENTENCES = /[.!\n]+/;

/** An echo has only these words: "obrigada, mas não vou conseguir ir" is never one. */
const ECHO_WORDS = new Set(
  (
    'ok okay okey blz beleza certo ta bom boa otimo otima show top perfeito isso joia legal ' +
    'obrigado obrigada obg brigado brigada grato grata gratidao valeu vlw agradeco tmj nada ' +
    'amem igualmente tambem pra para por nos voce voces vc vcs amigo amiga querido querida ' +
    'abraco abracos abs bj bjs beijo beijos tchau ate mais logo breve dia tarde noite semana ' +
    'feliz ano novo de um uma e muito muita'
  ).split(' '),
);
const WORDS = /[^\p{L}\p{N}]+/u;
/** After this, "bom dia" opens a new talk. */
const ECHO_MS = 3_600_000;

const everySentence = (text: string, closings: readonly RegExp[]): boolean => {
  if (REQUEST.test(plain(text))) return false;
  const sentences = text.split(SENTENCES).map(plain).filter(Boolean);
  return (
    sentences.length > 0 && sentences.every((one) => closings.some((closing) => closing.test(one)))
  );
};

export const onlyFarewell = (text: string): boolean => everySentence(text, CLOSING);

/** The goodbye was already answered, and this only echoes it. */
export const echoesFarewell = (text: string, before: string): boolean =>
  text.trim().length > 0 &&
  !text.includes('?') &&
  everySentence(before, REPLY_CLOSING) &&
  plain(text)
    .split(WORDS)
    .filter(Boolean)
    .every((word) => ECHO_WORDS.has(word));

export async function farewellToSkip(
  { db, now }: { db: Db; now: Date },
  { tenantId, conversationId, messages }: RespondInput,
): Promise<boolean> {
  const text = messages.map((message) => message.text ?? '').join('\n');
  if (onlyFarewell(text)) {
    const personal = await db.withTenant(tenantId, (tx) => personalSuggested(tx, conversationId));
    if (personal) return true;
  }
  const said = await recentSaid({ db, tenantId, conversationId });
  const last = said.findLast((one) => !one.patient);
  if (!last || now.getTime() - last.createdAt.getTime() > ECHO_MS) return false;
  return echoesFarewell(text, repliesBefore(said, turnMessages(said).length));
}
