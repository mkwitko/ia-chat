// H-277: people say numbers in words ("duzentos reais", "duas horas antes"), and speech is written
// down either way. The digits of those words are added to the owner's text, never replace it.

const HUNDRED = 100;
const TEN = 10;
const WORDS: Readonly<Record<string, number>> = {
  dois: 2,
  duas: 2,
  três: 3,
  tres: 3,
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
  quatorze: 14,
  catorze: 14,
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
  mil: 1000,
};
const WORD = /\p{L}+/gu;
const AND = 'e';

/** "trezentos e vinte" adds up; "oito e doze" are two numbers. */
const continues = (sum: number, next: number): boolean =>
  sum >= HUNDRED ? next < HUNDRED : sum > TEN && sum % TEN === 0 && next < TEN;

/** Every number written in words, as digits. */
function spelledNumbers(words: readonly string[]): number[] {
  const found: number[] = [];
  let open = false;
  for (const word of words.filter((one) => one !== AND)) {
    const value = WORDS[word];
    const sum = found.at(-1) ?? 0;
    if (value !== undefined && open && continues(sum, value)) found[found.length - 1] = sum + value;
    else if (value !== undefined) found.push(value);
    open = value !== undefined;
  }
  return found;
}

const UNITS = ['hora', 'dia'] as const;

/** "duas horas" also as "2 horas", so spans of time read the same way. */
function spelledSpans(words: readonly string[]): string[] {
  return words.flatMap((word, index) => {
    const value = WORDS[word];
    const unit = words[index + 1] ?? '';
    const isSpan = value !== undefined && UNITS.some((one) => unit.startsWith(one));
    return isSpan ? [`${String(value)} ${unit}`] : [];
  });
}

/** The owner's words followed by the digits of the numbers written in words. */
export function withDigits(text: string): string {
  const words = text.toLowerCase().match(WORD) ?? [];
  return [text, ...spelledSpans(words), ...spelledNumbers(words).map(String)].join('\n');
}
