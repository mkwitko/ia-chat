import { numbersIn } from './numbers.ts';

// H-276: the code's checks on what the settings chat says. A reply never carries a number that is
// not in the account or in the owner's words, and never says a change was made: only the owner's
// tap on "Aplicar" makes one.

const UUID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gi;
const CLAIMS_DONE =
  /(?<!\p{L})(?:já )?(?:mudei|alterei|atualizei|ajustei|apliquei|salvei|cadastrei|configurei|liguei|desliguei|removi|adicionei)(?!\p{L})/iu;

/** `known` is everything the model was given; ids are left out, their digits prove nothing. */
export function replyIsBacked(reply: string, known: string): boolean {
  if (CLAIMS_DONE.test(reply)) return false;
  const numbers = numbersIn(known.replace(UUID, ' '));
  return [...numbersIn(reply)].every((value) => numbers.has(value));
}
