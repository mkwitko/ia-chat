// Spec 04, "Validação da saída": the clock times of a text, as the validator reads them.
// H-185: also the spoken forms ("9 da manhã", "três da tarde", "às nove horas", "15 horas",
// "meio-dia"), so a time shown that way counts as shown.

// "15h", "15h30", "16:30": hours, a colon or "h", optional minutes.
const TIME = /(\d{1,2})[:h](\d{0,2})\b/gi;
const SPOKEN: Readonly<Record<string, number>> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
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
};
const NUMBER = `(\\d{1,2}|${Object.keys(SPOKEN).join('|')})`;
const END = '(?![\\p{L}\\d])';
// "9 da manhã", "três da tarde", "nove horas da manhã".
const WITH_PERIOD = new RegExp(
  `\\b${NUMBER}\\s+(?:horas?\\s+)?(?:da|de|pela)\\s+(manhã|madrugada|tarde|noite)${END}`,
  'giu',
);
// "às 9 horas", "às nove horas"; the number is the match, so it dedupes with the form above.
const AFTER_AT = new RegExp(`(?<=(?<![\\p{L}])(?:às?|as)\\s+)${NUMBER}\\s+horas?${END}`, 'giu');
// "15 horas": past noon a plain "N horas" is a time unless it is a span ("15 horas de antecedência").
const AFTERNOON_HOURS = /\b(1[3-9]|2[0-3])\s+horas\b(?!\s+(?:de|antes|depois|atrás|seguidas))/giu;
const NOON = /\bmeio[-\s]dia\b/giu;
const MIDNIGHT = /\bmeia[-\s]noite\b/giu;
// "3h da tarde": the period right after a numeric time moves it to the afternoon.
const PERIOD_AFTER = /^\s*(?:da|de|pela)\s+(tarde|noite)(?!\p{L})/iu;
const AFTERNOON_PERIOD = /^(tarde|noite)$/i;
const NOON_HOUR = 12;
const LAST_HOUR = 23;
const PAD = 2;

const hourOf = (word: string): number => SPOKEN[word.toLowerCase()] ?? Number(word);
const inPeriod = (hours: number, period: string): number =>
  AFTERNOON_PERIOD.test(period) && hours < NOON_HOUR ? hours + NOON_HOUR : hours;
const clock = (hours: number, minutes = '') =>
  `${String(hours).padStart(PAD, '0')}:${minutes.padEnd(PAD, '0')}`;

interface TimeMatch {
  time: string;
  index: number;
}

/** Every time of day written in a text, as HH:MM. Also used to allow the profile's own times. */
export function timesIn(text: string): string[] {
  return timeMatches(text).map(({ time }) => time);
}

function numeric(text: string): TimeMatch[] {
  return [...text.matchAll(TIME)]
    .filter(({ 1: hours = '' }) => Number(hours) <= LAST_HOUR)
    .map(({ 0: whole, 1: hours = '', 2: minutes = '', index }) => {
      const period = PERIOD_AFTER.exec(text.slice(index + whole.length))?.[1] ?? '';
      return { time: clock(inPeriod(Number(hours), period), minutes), index };
    });
}

function spoken(text: string): TimeMatch[] {
  const found = new Map<number, string>();
  for (const { 1: word = '', 2: period = '', index } of text.matchAll(WITH_PERIOD))
    found.set(index, clock(inPeriod(hourOf(word), period)));
  for (const { 1: word = '', index } of text.matchAll(AFTER_AT))
    if (!found.has(index)) found.set(index, clock(hourOf(word)));
  for (const { 1: hours = '', index } of text.matchAll(AFTERNOON_HOURS))
    found.set(index, clock(Number(hours)));
  for (const { index } of text.matchAll(NOON)) found.set(index, clock(NOON_HOUR));
  for (const { index } of text.matchAll(MIDNIGHT)) found.set(index, clock(0));
  return [...found].map(([index, time]) => ({ time, index }));
}

export function timeMatches(text: string): TimeMatch[] {
  return [...numeric(text), ...spoken(text)].sort((a, b) => a.index - b.index);
}
