// Brazilian phones: typed as "(11) 91234-5678"; the API reads that and adds +55 itself.

const NOTHING = '';
const COUNTRY = '55';
const AREA_LENGTH = 2;
const NATIONAL_MAX = 11;
const NATIONAL_MIN = 10;
// Landline: 8 digits after the area code (4 + 4); mobile: 9 (5 + 4).
const LANDLINE_REST = 8;
const SHORT_HALF = 4;
const LONG_HALF = 5;
const BRAZIL = /^\+?55(\d{10,11})$/;
const PUNCTUATION = /[\s()-]/g;

/** National digits only: a pasted +55 is dropped, anything past 11 digits too. */
export function phoneDigits(value: string): string {
  const digits = value.replaceAll(/\D/g, NOTHING);
  const pastedCountry = digits.length > NATIONAL_MAX && digits.startsWith(COUNTRY);
  return (pastedCountry ? digits.slice(COUNTRY.length) : digits).slice(0, NATIONAL_MAX);
}

/** "(11) 91234-5678" or "(11) 3123-4567" as the user types; never ends on a separator. */
export function maskPhone(value: string): string {
  const digits = phoneDigits(value);
  if (!digits) return NOTHING;
  const area = digits.slice(0, AREA_LENGTH);
  const rest = digits.slice(AREA_LENGTH);
  if (!rest) return `(${area}`;
  const half = rest.length > LANDLINE_REST ? LONG_HALF : SHORT_HALF;
  if (rest.length <= half) return `(${area}) ${rest}`;
  return `(${area}) ${rest.slice(0, half)}-${rest.slice(half)}`;
}

/** A whole Brazilian number (area code + 8 or 9 digits) has been typed. */
export const phoneComplete = (value: string): boolean => phoneDigits(value).length >= NATIONAL_MIN;

/** A stored number ("+5511912345678") the way people read it; foreign numbers unchanged. */
export function formatPhone(stored: string): string {
  const national = BRAZIL.exec(stored.replaceAll(PUNCTUATION, NOTHING))?.[1];
  return national ? maskPhone(national) : stored;
}
