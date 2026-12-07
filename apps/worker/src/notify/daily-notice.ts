import { localParts } from '@app/core';
import type { DailySummaryData } from '@app/db';
import type { Notice } from './reasons.ts';

// H-108: the morning push says how many and when, never who and never what was written (RN-38).
// The same text is what the WhatsApp version would carry (not sent: it needs a UTILITY template).

const AGENDA_PATH = '/agenda?dia=';
const TAG = 'daily-summary';
const MINUTES_PER_HOUR = 60;
const PAD = 2;
const ONE = 1;

export const DailyCopy = {
  title: 'Seu dia',
  agenda: (count: number, first: string, last: string) =>
    count === ONE
      ? `1 atendimento hoje, às ${first}`
      : `${String(count)} atendimentos hoje, de ${first} a ${last}`,
  toConfirm: (count: number) =>
    count === ONE ? '1 Pix para confirmar' : `${String(count)} Pix para confirmar`,
  waiting: (count: number) =>
    count === ONE ? '1 conversa esperando você' : `${String(count)} conversas esperando você`,
  toMark: (count: number) =>
    count === ONE
      ? '1 atendimento de ontem para marcar'
      : `${String(count)} atendimentos de ontem para marcar`,
} as const;

function clock(instant: Date, timezone: string): string {
  const { minuteOfDay } = localParts(instant, timezone);
  const hour = String(Math.floor(minuteOfDay / MINUTES_PER_HOUR)).padStart(PAD, '0');
  return `${hour}:${String(minuteOfDay % MINUTES_PER_HOUR).padStart(PAD, '0')}`;
}

/** The sentences of the summary, in the order of the day; empty when there is nothing to say. */
export function dailyLines(data: DailySummaryData, timezone: string): string[] {
  const { today, toConfirm, waiting, toMark } = data;
  const first = today[0];
  const last = today.at(-ONE);
  return [
    first && last
      ? DailyCopy.agenda(today.length, clock(first, timezone), clock(last, timezone))
      : '',
    toConfirm > 0 ? DailyCopy.toConfirm(toConfirm) : '',
    waiting > 0 ? DailyCopy.waiting(waiting) : '',
    toMark > 0 ? DailyCopy.toMark(toMark) : '',
  ].filter(Boolean);
}

/** Undefined for a day with nothing to say: an empty summary is not worth a notification. */
export function buildDailyNotice(data: DailySummaryData, timezone: string): Notice | undefined {
  const lines = dailyLines(data, timezone);
  if (lines.length === 0) return undefined;
  return {
    title: DailyCopy.title,
    body: `${lines.join('. ')}.`,
    url: `${AGENDA_PATH}${data.day}`,
    tag: TAG,
    urgent: false,
  };
}
