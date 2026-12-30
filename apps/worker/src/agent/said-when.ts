import { datedSlotsIn } from '@app/ai';
import type { ModelMessage } from 'ai';

// H-302 (pilot, 30/12/2026): the history had no dates. "Pode ser amanhã 13h", written the day
// before, was read as today's "amanhã" and the client was told the wrong day.

const LOCALE = 'pt-BR';
const MS_PER_DAY = 86_400_000;
/** "terça-feira, 29/12, 07:44" */
const MOMENT = {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
} as const;
const DATE = { day: '2-digit', month: '2-digit' } as const;
const DAY = { weekday: 'long', ...DATE } as const;
const RECENT_DAYS = ['hoje', 'ontem', 'anteontem'] as const;

export interface Clock {
  now: Date;
  timezone: string;
}

/** Calendar days between the two instants, by the clinic's clock. */
function daysAgo(at: Date, { now, timezone }: Clock): number {
  const day = (instant: Date) =>
    Date.parse(instant.toLocaleDateString('en-CA', { timeZone: timezone }));
  return Math.round((day(now) - day(at)) / MS_PER_DAY);
}

const agoWords = (days: number): string => RECENT_DAYS[days] ?? `há ${String(days)} dias`;

/** In words only: a clock time here would count as a fact of the agenda in the checks. */
export function agoLabel(at: Date, clock: Clock): string {
  return agoWords(daysAgo(at, clock));
}

export const dayLabel = (at: Date, timezone: string): string =>
  at.toLocaleDateString(LOCALE, { ...DAY, timeZone: timezone });

/** What each word is worth in days; the longer one first, "amanhã" is inside it. */
const RELATIVE: readonly { word: RegExp; name: string; days: number }[] = [
  { word: /(?<!\p{L})depois de amanh[ãa](?!\p{L})/giu, name: 'depois de amanhã', days: 2 },
  { word: /(?<!\p{L})(?:amanh[ãa]|ma[nñ]ana)(?!\p{L})/giu, name: 'amanhã', days: 1 },
  { word: /(?<!\p{L})hoje(?!\p{L})/giu, name: 'hoje', days: 0 },
];
const AHEAD = ['hoje', 'amanhã'] as const;

/**
 * The sum is done here: with the date alone the model still said "amanhã" for today in 1 of 6 live
 * runs. '; "amanhã" aqui é hoje' for a message of yesterday; empty for one of today.
 */
function relativeNote(text: string, at: Date, clock: Clock): string {
  const ago = daysAgo(at, clock);
  if (ago <= 0) return '';
  let rest = text;
  const notes = RELATIVE.flatMap(({ word, name, days }) => {
    const without = rest.replace(word, '');
    if (without === rest) return [];
    rest = without;
    const real = days >= ago ? AHEAD[days - ago] : agoWords(ago - days);
    return [`"${name}" aqui é ${real ?? name}`];
  });
  return notes.map((note) => `; ${note}`).join('');
}

/** Day-and-time pairs of a message whose day is "hoje" or "amanhã": a correct reply may write the date. */
export function relativeSlots(text: string, at: Date, timezone: string): string[] {
  const dated = RELATIVE.reduce(
    (said, { word, days }) =>
      said.replace(word, () =>
        new Date(at.getTime() + days * MS_PER_DAY).toLocaleDateString(LOCALE, {
          ...DATE,
          timeZone: timezone,
        }),
      ),
    text,
  );
  return dated === text ? [] : datedSlotsIn(dated);
}

/** "[dito ontem; "amanhã" aqui é hoje] ...", for a tool result. */
export const saidLine = (text: string, at: Date, clock: Clock): string =>
  `[dito ${agoLabel(at, clock)}${relativeNote(text, at, clock)}] ${text}`;

/**
 * The message as the model reads it: "[ontem, terça-feira, 29/12, 07:44; "amanhã" aqui é hoje] Pode
 * ser amanhã". The assistant's own line is marked only when it needs the sum: the model copies marks.
 */
export function withMoment(message: ModelMessage, at: Date, input: Clock & { own: boolean }) {
  if (Array.isArray(message.content)) return message;
  const note = relativeNote(message.content, at, input);
  if (input.own && !note) return message;
  const moment = at.toLocaleString(LOCALE, { ...MOMENT, timeZone: input.timezone });
  const content = `[${agoLabel(at, input)}, ${moment}${note}] ${message.content}`;
  return { ...message, content } as ModelMessage;
}
