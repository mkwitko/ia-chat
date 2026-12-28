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

/** Digits in a written text must come from the owner's words: a price or a time is never invented. */
export const digitsBacked = (written: string, text: string): boolean => {
  const known = numbersIn(text);
  return [...numbersIn(written)].every((value) => known.has(value));
};

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1_440;
const MINUTES_PER_WEEK = 10_080;
const HALF_HOUR = 30;
const SPOKEN: readonly (readonly [RegExp, number])[] = [
  [/(?<!\p{L})(?:uma|1) hora(?!s| e)/iu, MINUTES_PER_HOUR],
  [/(?<!\p{L}|e )meia hora/iu, HALF_HOUR],
  [/(?<!\p{L})(?:um|1) dia(?!s)/iu, MINUTES_PER_DAY],
  [/(?<!\p{L})(?:uma|1) semana(?!s)/iu, MINUTES_PER_WEEK],
  [/(?<!\p{L})(?:véspera|dia anterior)/iu, MINUTES_PER_DAY],
];
const HOURS = /(\d{1,3}) ?h(?:oras?)?(?!\p{L})(?: ?e? ?(\d{1,2})(?!\d))?/giu;
const DAYS = /(\d{1,2}) ?dias?(?!\p{L})/giu;
const SPACES = /\s+/g;

/** Minutes are backed as written or as hours and days: "24 horas", "1h30", "uma hora", "2 dias". */
export function minutesInText(minutes: number, written: string): boolean {
  const text = written.replace(SPACES, ' ');
  if (numberInText(minutes, text)) return true;
  const hours = [...text.matchAll(HOURS)].flatMap(([, whole = '0', rest = '0']) => {
    const full = Number(whole) * MINUTES_PER_HOUR;
    return [full, full + Number(rest)];
  });
  const days = [...text.matchAll(DAYS)].map(([, count = '0']) => Number(count) * MINUTES_PER_DAY);
  const spoken = SPOKEN.filter(([said]) => said.test(text)).map(([, value]) => value);
  return [...hours, ...days, ...spoken].includes(minutes);
}
