// Spec 04, "Validação da saída": the clock times of a text, as the validator reads them.
// H-185: also the spoken forms ("9 da manhã", "três da tarde", "às nove horas", "15 horas",
// "meio-dia"), so a time shown that way counts as shown.

// "15h", "15h30", "16:30", "15:30h", "16h45min", "11hs", "11hrs", "12 hs" (H-256): hours, a colon
// or "h", minutes.
const MARK = '(?:hrs|hs|h)';
const TIME = new RegExp(
  `(?<!\\d)(\\d{1,2})(?::(\\d{2})${MARK}?|\\s?(?:hrs|hs)|${MARK}(?:(\\d{2})(?:min)?)?)(?![\\p{L}\\d])`,
  'giu',
);
/** Hours in words, with and without accent: also read by the slot pick. */
export const SPOKEN_HOURS: Readonly<Record<string, number>> = {
  um: 1,
  uma: 1,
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
};
const NUMBER = `(\\d{1,2}|${Object.keys(SPOKEN_HOURS).join('|')})`;
const END = '(?![\\p{L}\\d])';
const HALF = '(\\s+e\\s+meia)?';
// "9 da manhã", "três da tarde", "nove horas da manhã".
const WITH_PERIOD = new RegExp(
  `\\b${NUMBER}${HALF}\\s+(?:horas?\\s+)?(?:da|de|pela)\\s+(manhã|madrugada|tarde|noite)${END}`,
  'giu',
);
// "às 9 horas", "às nove horas", "às 3 e meia horas"; the number is the match, so it dedupes with the form above.
const AFTER_AT = new RegExp(
  `(?<=(?<![\\p{L}])(?:às?|as)\\s+)${NUMBER}${HALF}\\s+horas?${END}`,
  'giu',
);
// "às 9 ou às 16": a bare number after "às" is a time unless a count, a date or a unit follows.
const NOT_A_TIME =
  '(?!\\s*(?:[/\\d:%]|de\\b|sess|vezes|reais|pessoas|dias|min|h(?:r?s)?\\b|[,.]\\d))';
const BARE_AT = new RegExp(`(?<=(?<![\\p{L}])às\\s+)${NUMBER}${HALF}${NOT_A_TIME}${END}`, 'giu');
// "15 horas": past noon a plain "N horas" is a time unless it is a span ("15 horas de antecedência").
const AFTERNOON_HOURS = /\b(1[3-9]|2[0-3])\s+horas\b(?!\s+(?:de|antes|depois|atrás|seguidas))/giu;
const NOON = /\bmeio[-\s]dia(\s+e\s+meia)?(?!\p{L})/giu;
const MIDNIGHT = /\bmeia[-\s]noite(\s+e\s+meia)?(?!\p{L})/giu;
// "3h da tarde": the period right after a numeric time moves it to the afternoon.
const PERIOD_AFTER = /^\s*(?:da|de|pela)\s+(tarde|noite)(?!\p{L})/iu;
const AFTERNOON_PERIOD = /^(tarde|noite)$/i;
const NIGHT_PERIOD = /^(?:noite|madrugada)$/i;
// A span, not a time of day: "dura 1h", "em até 2h", "leva cerca de 1h30", "1h30 de duração".
const DURATION_BEFORE =
  /(?:^|\P{L})(?:dura|duram|demora|leva|em|em até|por|duração de|cerca de|aproximadamente|mais de|menos de)$/iu;
// "sessão de 1h", "tem 1h": a span only when short; "tem 15h livre" and "de 9h às 18h" are times.
const SHORT_DURATION_BEFORE =
  /(?:^|\P{L})(?:tem|(?:sess[ãa]o|sess[õo]es|consulta|atendimento|avalia[çc][ãa]o|retorno) de)$/iu;
const DURATION_AFTER = /^\s+de dura[çc][ãa]o/iu;
const FILLER_END = /\s(?:uns|umas)$/iu;
const LOOKBEHIND = 20;
const MAX_SHORT_HOURS = 3;
const HALF_HOUR = 30;
const NOON_HOUR = 12;
const LAST_HOUR = 23;
const PAD = 2;

const hourOf = (word: string): number => SPOKEN_HOURS[word.toLowerCase()] ?? Number(word);
const inPeriod = (hours: number, period: string): number => {
  if (hours === NOON_HOUR && NIGHT_PERIOD.test(period)) return 0;
  return AFTERNOON_PERIOD.test(period) && hours < NOON_HOUR ? hours + NOON_HOUR : hours;
};
const clock = (hours: number, minutes = '', half = false) =>
  `${String(hours).padStart(PAD, '0')}:${half ? String(HALF_HOUR) : minutes.padEnd(PAD, '0')}`;

interface TimeMatch {
  time: string;
  index: number;
  end: number;
}

/** Every time of day written in a text, as HH:MM. Also used to allow the profile's own times. */
export function timesIn(text: string): string[] {
  return timeMatches(text).map(({ time }) => time);
}

function numeric(text: string): TimeMatch[] {
  return [...text.matchAll(TIME)]
    .filter(({ 1: hours = '' }) => Number(hours) <= LAST_HOUR)
    .map(({ 0: whole, 1: hours = '', 2: colon = '', 3: after = '', index }) => {
      const end = index + whole.length;
      const period = PERIOD_AFTER.exec(text.slice(end))?.[1] ?? '';
      return { time: clock(inPeriod(Number(hours), period), colon || after), index, end };
    });
}

function spoken(text: string): TimeMatch[] {
  const found = new Map<number, TimeMatch>();
  const put = ({ 0: whole, index }: RegExpExecArray, time: string) =>
    found.set(index, { time, index, end: index + whole.length });
  for (const match of text.matchAll(WITH_PERIOD)) {
    const { 1: word = '', 2: half = '', 3: period = '' } = match;
    put(match, clock(inPeriod(hourOf(word), period), '', Boolean(half)));
  }
  for (const match of [...text.matchAll(AFTER_AT), ...text.matchAll(BARE_AT)]) {
    const { 1: word = '', 2: half = '' } = match;
    if (!found.has(match.index) && hourOf(word) <= LAST_HOUR)
      put(match, clock(hourOf(word), '', Boolean(half)));
  }
  for (const match of text.matchAll(AFTERNOON_HOURS)) put(match, clock(Number(match[1])));
  for (const match of text.matchAll(NOON)) put(match, clock(NOON_HOUR, '', Boolean(match[1])));
  for (const match of text.matchAll(MIDNIGHT)) put(match, clock(0, '', Boolean(match[1])));
  return [...found.values()];
}

function isDuration(text: string, { time, index, end }: TimeMatch): boolean {
  const head = text
    .slice(Math.max(0, index - LOOKBEHIND), index)
    .trimEnd()
    .replace(FILLER_END, '');
  const short = Number(time.slice(0, PAD)) <= MAX_SHORT_HOURS && SHORT_DURATION_BEFORE.test(head);
  return short || DURATION_BEFORE.test(head) || DURATION_AFTER.test(text.slice(end));
}

/** The times of day in a text with their place; spans ("dura 1h", "sessão de 1h") are no time. */
export function timeMatches(text: string): TimeMatch[] {
  return [...numeric(text), ...spoken(text)]
    .filter((match) => !isDuration(text, match))
    .sort((a, b) => a.index - b.index);
}
