// RF-81: CPF (11 digits) or CNPJ (14 digits), masked as the user types. The API gets digits only.

const CPF_LENGTH = 11;
const CNPJ_LENGTH = 14;
const NOTHING = '';
const SLOT = '#';
const CPF_PATTERN = '###.###.###-##';
const CNPJ_PATTERN = '##.###.###/####-##';

export const documentDigits = (value: string): string =>
  value.replaceAll(/\D/g, NOTHING).slice(0, CNPJ_LENGTH);

function fill(digits: string[], pattern: string): string {
  let masked = NOTHING;
  for (const char of pattern) {
    if (digits.length === 0) break;
    masked += char === SLOT ? (digits.shift() ?? NOTHING) : char;
  }
  return masked;
}

/** 000.000.000-00 up to 11 digits, 00.000.000/0000-00 from 12 to 14. */
export function maskDocument(value: string): string {
  const digits = Array.from(documentDigits(value));
  return fill(digits, digits.length > CPF_LENGTH ? CNPJ_PATTERN : CPF_PATTERN);
}
