import { words } from '../agenda/name-match.ts';
import type { Ctx } from './model.ts';
import type { ClientRef } from './state.ts';

// H-284: "Ana, João e Pedro já são meus clientes". The model only repeats the names or phone
// numbers the owner wrote; who they are is found here, so the client list never goes to the
// model. A name nobody has, or more than one person has, becomes a question instead of a guess.

const NON_DIGITS = /\D/g;
const LEADING_ZEROS = /^0+/;
/** Brazil's country code, only when a whole national number follows it. */
const COUNTRY = /^55(?=\d{10,11}$)/;
/** The ninth digit of a mobile, with or without the area code: old numbers still lack it. */
const NINTH = /^(\d{2})?9(?=\d{8}$)/;
const ENDING = 4;
const MOST_SHOWN = 5;
const NAMELESS = 'Sem nome';

const digitsOf = (text: string): string => text.replace(NON_DIGITS, '');
const withArea = (text: string): string =>
  digitsOf(text).replace(LEADING_ZEROS, '').replace(COUNTRY, '');
const national = (text: string): string => withArea(text).replace(NINTH, '$1');

/** By digits alone: "(11) 90000-8888" comes back from the model as "+5511900008888". */
export const phoneSaid = (phone: string, text: string): boolean =>
  withArea(phone).length > 0 && digitsOf(text).includes(withArea(phone));

/** The whole number, without the area code, or just how it ends. */
function hasNumber(phone: string | null, said: string): boolean {
  const wanted = digitsOf(said);
  if (!wanted) return true;
  if (!phone || wanted.length < ENDING) return false;
  return national(phone).endsWith(national(said));
}

const PHONE = /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[\s-]?\d{4}(?!\d)/g;
/** The phone the owner wrote, when there is only one: the model forgets to repeat it at times. */
export function onlyPhoneIn(text: string): string | null {
  const found = new Set((text.match(PHONE) ?? []).map(withArea));
  const [only] = found;
  return found.size === 1 && only ? only : null;
}

export const clientLabel = ({ name, phone }: ClientRef): string =>
  phone ? `${name ?? NAMELESS} (final ${phone.slice(-ENDING)})` : (name ?? NAMELESS);

/** Everyone with all the words and the number said; exactly that name wins over longer ones. */
function named(said: string, clients: readonly ClientRef[]): ClientRef[] {
  const wanted = words(said);
  if (wanted.length === 0 && !digitsOf(said)) return [];
  const found = clients.filter(({ name, phone }) => {
    const own = new Set(words(name ?? ''));
    return wanted.every((word) => own.has(word)) && hasNumber(phone, said);
  });
  const exact = found.filter(({ name }) => words(name ?? '').join(' ') === wanted.join(' '));
  return wanted.length > 0 && exact.length > 0 ? exact : found;
}

/** The name or number came from the owner's words, accents and case aside. */
function saidByOwner(name: string, text: string): boolean {
  const written = new Set(words(text));
  return words(name).every((word) => written.has(word)) && digitsOf(text).includes(digitsOf(name));
}

const doubt = (said: string, found: readonly ClientRef[]): string => {
  const shown = found.slice(0, MOST_SHOWN).map(clientLabel).join(', ');
  const more = found.length > MOST_SHOWN ? ' e outras' : '';
  return `Tem mais de uma pessoa com ${said}: ${shown}${more}. Qual delas? Pode dizer o sobrenome ou o final do telefone.`;
};

/** The one client a name means, or what to tell the owner. */
export type Found = { client: ClientRef } | { missing: string } | { doubt: string };

export function findClient(said: string, { text, state }: Ctx): Found {
  const found = saidByOwner(said, text) ? named(said, state.clients) : [];
  const [client] = found;
  if (!client) return { missing: said };
  return found.length > 1 ? { doubt: doubt(said, found) } : { client };
}
