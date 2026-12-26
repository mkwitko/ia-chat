import { backed, type FoundClaim } from './claims.ts';
import { Violation } from './violations.ts';

// H-256: a Pix key, a phone, a document, an e-mail or a site in the reply must be written somewhere
// the turn read: the owner's profile, a tool result or the chat. A made-up Pix key sends the
// patient's money to a stranger. Booking and payment links have their own, stricter check.

const SPACES = /\s+/;
const OPENING = /^[("'*_<]+/;
const CLOSING = /(?<![)"'*_>.,;:!?/])[)"'*_>.,;:!?/]+$/;
const EMAIL = /\w@[\w-]+\.\w/;
const LINK = /^(?:https?:\/\/|www\.)/i;
const DOMAIN = /^[\w.-]+\.(?:com|net|org|med|site|app)(?:\.br)?(?:\/|$)/i;
const RANDOM_KEY = /^[\da-f]{8}-[\da-f-]{27}$/i;
const HANDLED = /\/agendar#|asaas\.com/i;
const SCHEME = /^(?:https?:\/\/)?(?:www\.)?/i;
/** "08/01", "08/01/2027": a date is no document. */
const DATE = /(?<!\d)\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?!\d)/g;
/** Digits with what people put between them; phones, CPF, CNPJ and CEP have eight or more. */
const NUMBER = /\d[\d ().\-/]{6,}\d/g;
const COUNTRY = /^55(?=\d{10,11}$)/;
const NOT_DIGIT = /\D/g;
const MIN_DIGITS = 8;

const digitsOf = (text: string) => text.replace(NOT_DIGIT, '');
const isContact = (word: string) =>
  [EMAIL, LINK, DOMAIN, RANDOM_KEY].some((pattern) => pattern.test(word));

export function contactClaims(text: string, written: string | undefined): FoundClaim[] {
  if (written === undefined) return [];
  const known = written.toLowerCase();
  const words = text.split(SPACES).map((word) => word.replace(OPENING, '').replace(CLOSING, ''));
  const contacts = words.filter((word) => isContact(word) && !HANDLED.test(word));
  const rest = words.filter((word) => !isContact(word)).join(' ');
  const numbers = (rest.replace(DATE, ',').match(NUMBER) ?? [])
    .map((one) => digitsOf(one).replace(COUNTRY, ''))
    .filter((one) => one.length >= MIN_DIGITS);
  const held = digitsOf(known);
  return [
    ...contacts.map((one) => claim(one, known.includes(one.toLowerCase().replace(SCHEME, '')))),
    ...numbers.map((one) => claim(one, held.includes(one))),
  ];
}

const claim = (value: string, ok: boolean) => backed(Violation.unknownContact, value, ok);
