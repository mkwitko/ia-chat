// Spec 04, "Validação da saída": the amounts of a text, as the validator reads them.
// H-193: besides "R$ 180,00" and "200 reais": "180,00" after a price word, "R$ 1,8 mil" and the
// amount in words ("duzentos reais", "mil e oitocentos"). Times, durations and dates stay out.

export interface MoneyMatch {
  cents: number;
  index: number;
}

const CENTS_PER_REAL = 100;
const THOUSAND = 1000;
const MIN_WORDS_ONLY = 100;
const MIN_WORDS_COUNT = 2;
const TENTH = 10;
// A trailing period is punctuation ("R$ 180."); the amount is not followed by "mil" ("R$ 1,8 mil").
const MONEY = /R\$\s?([\d.]+)(?:,(\d{2}))?(?!\d)(?!(?:,\d{1,2})?\s?mil\b)/g;
// "200 reais", "uns 90 reais".
const MONEY_REAIS = /\b([\d.]+)(?:,(\d{2}))? ?reais\b/gi;
// "R$ 1,8 mil", "2 mil reais": the thousands, with the currency on one side.
const MONEY_MIL = /(R\$\s?)?\b(\d+)(?:,(\d))?\s?mil\b(\s+reais\b)?/gi;
// "sai por 180,00": two decimals are money, unless a unit or a percent follows.
const MONEY_PLAIN = /(?<![\d.,]|R\$\s?)((?:\d{1,3}\.)*\d+),(\d{2})(?![\d%])/gi;
const UNIT_AFTER = /^\s?(?:h|min|km|kg|m\b)/i;
// H-244: "a sessão custa 250", "sai por duzentos": no currency, but the words before say it is one.
const PRICE_LEAD =
  /(?<!\p{L})(?:cust(?:a|am|ou)|sai|saem|ficam?|valor|preço|cobramos)(?: (?:é|de|em|por|só))* $/iu;
const BARE_NUMBER = /(?<![\d.,:/$])\d{2,4}(?![\d:/%ºª]|[.,]\d)/g;
const WORD_AFTER = /^\s*(\p{L}+)/u;
const OTHER_UNITS = ['h', 'hs', 'hora', 'horas', 'min', 'mins', 'minuto', 'minutos', 'dia', 'dias'];
const OTHER_UNIT: ReadonlySet<string> = new Set([
  ...OTHER_UNITS,
  ...['m', 'km', 'metros', 'x', 'vezes', 'sessão', 'sessões', 'reais', 'mil'],
]);
const TRAILING_DOT = /\.$/;
const DOTS = /\./g;

const UNITS: Readonly<Record<string, number>> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  catorze: 14,
  quatorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
  cem: 100,
  cento: 100,
  duzentos: 200,
  trezentos: 300,
  quatrocentos: 400,
  quinhentos: 500,
  seiscentos: 600,
  setecentos: 700,
  oitocentos: 800,
  novecentos: 900,
};
const MIL = 'mil';
const WORD = `(?:${[...Object.keys(UNITS), MIL].join('|')})`;
// "mil e oitocentos", "cento e oitenta reais", "dois mil".
const WORDS = new RegExp(
  `(?<!\\p{L})${WORD}(?:\\s+(?:e\\s+)?${WORD})*(?!\\p{L})(\\s+reais(?!\\p{L}))?`,
  'giu',
);
const PER_CENT = /^\s+por\s+cento/iu;
// "2 mil reais": the digits read it already.
const AFTER_DIGIT = /\d\s*$/;

const reaisOf = (digits: string): number =>
  Number(digits.replace(TRAILING_DOT, '').replace(DOTS, ''));

/** The value of a phrase of number words, in reais. */
function wordsValue(words: readonly string[]): number {
  let total = 0;
  let current = 0;
  for (const word of words) {
    if (word === MIL) {
      total += (current || 1) * THOUSAND;
      current = 0;
    } else current += UNITS[word] ?? 0;
  }
  return total + current;
}

function inWords(text: string): MoneyMatch[] {
  return [...text.matchAll(WORDS)].flatMap(({ 0: whole, 1: reais, index }) => {
    const words = whole
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word in UNITS || word === MIL);
    const value = wordsValue(words);
    const several = words.length >= MIN_WORDS_COUNT || PRICE_LEAD.test(text.slice(0, index));
    const bare = value >= MIN_WORDS_ONLY && several;
    const per =
      PER_CENT.test(text.slice(index + whole.length)) || AFTER_DIGIT.test(text.slice(0, index));
    return (reais || bare) && !per && value > 0 ? [{ cents: value * CENTS_PER_REAL, index }] : [];
  });
}

function afterPriceWord(text: string): MoneyMatch[] {
  return [...text.matchAll(BARE_NUMBER)]
    .filter(
      ({ 0: digits, index }) =>
        PRICE_LEAD.test(text.slice(0, index)) &&
        !OTHER_UNIT.has(
          WORD_AFTER.exec(text.slice(index + digits.length))?.[1]?.toLowerCase() ?? '',
        ),
    )
    .map(({ 0: digits, index }) => ({ cents: Number(digits) * CENTS_PER_REAL, index }));
}

function thousands(text: string): MoneyMatch[] {
  return [...text.matchAll(MONEY_MIL)]
    .filter(({ 1: symbol, 4: reais }) => (symbol ?? reais) !== undefined)
    .map(({ 2: whole = '0', 3: tenth = '0', index }) => ({
      cents: (Number(whole) * TENTH + Number(tenth)) * (THOUSAND / TENTH) * CENTS_PER_REAL,
      index,
    }));
}

/** Every amount written in a text, in cents, with where it starts. */
export function moneyMatches(text: string): MoneyMatch[] {
  const written = [
    ...text.matchAll(MONEY),
    ...text.matchAll(MONEY_REAIS),
    ...[...text.matchAll(MONEY_PLAIN)].filter(
      ({ 0: whole, index }) => !UNIT_AFTER.test(text.slice(index + whole.length)),
    ),
  ];
  return [
    ...written.map(({ 1: reais = '0', 2: cents = '0', index }) => ({
      cents: reaisOf(reais) * CENTS_PER_REAL + Number(cents),
      index,
    })),
    ...thousands(text),
    ...afterPriceWord(text),
    ...inWords(text),
  ];
}
