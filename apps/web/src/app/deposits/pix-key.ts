import { maskCnpj, maskCpf, documentDigits } from '@/lib/document-mask';
import { formatPhone, maskPhone, phoneDigits } from '@/lib/phone';

// The Pix key is picked by kind first, then typed with that kind's mask. The server keeps judging
// the key (normalizePixKey): this only sends it in a shape the server reads.

export const PixKind = {
  cpf: 'cpf',
  cnpj: 'cnpj',
  phone: 'phone',
  email: 'email',
  random: 'random',
} as const;
export type PixKind = (typeof PixKind)[keyof typeof PixKind];

export const PIX_KINDS: readonly PixKind[] = Object.values(PixKind);

const COUNTRY_CODE = '+55';
const AT = '@';
const CNPJ_DIGITS = 14;
const RANDOM_LENGTH = 36;
const RANDOM_KEY = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/** The kind of a saved key (the server stores digits, +55..., e-mail or the random key). */
export function kindOfStored(stored: string): PixKind | null {
  if (!stored) return null;
  if (stored.includes(AT)) return PixKind.email;
  if (stored.startsWith(COUNTRY_CODE)) return PixKind.phone;
  if (RANDOM_KEY.test(stored)) return PixKind.random;
  return documentDigits(stored).length === CNPJ_DIGITS ? PixKind.cnpj : PixKind.cpf;
}

/** Applies the kind's mask to what was typed. */
export function maskKey(kind: PixKind, text: string): string {
  switch (kind) {
    case PixKind.cpf:
      return maskCpf(text);
    case PixKind.cnpj:
      return maskCnpj(text);
    case PixKind.phone:
      return maskPhone(text);
    case PixKind.email:
      return text.trim();
    case PixKind.random:
      return text.trim().toLowerCase().slice(0, RANDOM_LENGTH);
    default:
      return kind satisfies never;
  }
}

/** A saved key the way the field shows it. */
export function displayKey(kind: PixKind, stored: string): string {
  return kind === PixKind.phone ? formatPhone(stored) : maskKey(kind, stored);
}

/** What goes to the server: phones get +55, the rest is sent as shown. */
export function keyToSend(kind: PixKind, shown: string): string {
  return kind === PixKind.phone ? `${COUNTRY_CODE}${phoneDigits(shown)}` : shown;
}
