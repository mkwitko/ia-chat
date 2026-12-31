import { plain } from '../agent/turn-text.ts';

// H-304: "ok, obrigada" after the professional answered closes the subject. Every word has to be a
// courtesy and one of them has to close it, so "obrigada, quinta às 16" and a lone "bom dia" do not count.

const CLOSING_WORDS = new Set(
  'ok okay blz beleza certo combinado perfeito show joia top maravilha entendi entendido tranquilo obrigado obrigada obg obrigadao valeu vlw agradeco agradecido agradecida gratidao tchau abraco abracos igualmente amem ta fechado'.split(
    ' ',
  ),
);
const FILLER_WORDS = new Set(
  'muito muita mto bom boa otimo otima dia tarde noite semana fim final de do da pra para por pela voce voces vc vcs tambem tbm dr dra doutor doutora eu te lhe tudo entao ate mais logo breve um uma e a o feliz ano novo natal festas atencao ajuda sim que deus abencoe'.split(
    ' ',
  ),
);
const NOT_WORD = /[^\p{L}\d]+/u;
const LAUGH = /^(?:k+|(?:ha|he|rs)+)$/;

export function nothingAsked(texts: readonly (string | null)[]): boolean {
  const said = plain(texts.map((text) => text ?? '').join('\n'));
  if (said.includes('?')) return false;
  const words = said.split(NOT_WORD).filter((word) => word && !LAUGH.test(word));
  if (words.length === 0) return true; // only emoji, laughter, or a file nobody reads
  return (
    words.every((word) => CLOSING_WORDS.has(word) || FILLER_WORDS.has(word)) &&
    words.some((word) => CLOSING_WORDS.has(word))
  );
}
