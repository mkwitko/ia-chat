const CENTS = 100;
const NUMBER = /\d+(?:[.,]\d+)*/g;
const NON_DIGITS = /\D/g;
const SEPARATORS = /[.,]/;

/** The numbers an owner typed: "R$ 1.800,50" gives 180050, 1800 and 50. */
export function numbersIn(text: string): Set<number> {
  const found = new Set<number>();
  for (const [written] of text.matchAll(NUMBER)) {
    found.add(Number(written.replace(NON_DIGITS, '')));
    for (const part of written.split(SEPARATORS)) found.add(Number(part));
  }
  return found;
}

export const numberInText = (value: number, text: string): boolean => numbersIn(text).has(value);

/** A price in cents is backed when the owner wrote it in cents or in reais. */
export function priceInText(cents: number, text: string): boolean {
  const numbers = numbersIn(text);
  return numbers.has(cents) || (cents % CENTS === 0 && numbers.has(cents / CENTS));
}
