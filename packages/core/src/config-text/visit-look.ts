import * as z from 'zod';
import type { ConfigState } from './state.ts';
import { timesText, type FreeTime } from './visit-changes.ts';
import { dayName, daysBetween } from './visit-words.ts';

// H-287: "quem vem hoje?", "que horários tenho livres sexta?". The model only says which days;
// the code writes the answer from the agenda, shown apart from the reply so that it is not sent
// back to the model with the conversation.

export const LookAt = {
  booked: 'booked',
  free: 'free',
  waitlist: 'waitlist',
  // H-289: talk-look.ts and the results routes.
  waiting: 'waiting',
  talk: 'talk',
  charges: 'charges',
  packages: 'packages',
  results: 'results',
} as const;
export type LookAt = (typeof LookAt)[keyof typeof LookAt];
export const MAX_LOOK_DAYS = 7;
/** `summary` is the month's numbers; the others are InsightQuery ids (packages/db). */
export const ResultQuestion = {
  summary: 'summary',
  priceNoBooking: 'price_no_booking',
  bookingsBySource: 'bookings_by_source',
  abandonmentByStage: 'abandonment_by_stage',
  unansweredQuestions: 'unanswered_questions',
  occupancyByDayPeriod: 'occupancy_by_day_period',
  leadsByService: 'leads_by_service',
  conversionByStage: 'conversion_by_stage',
} as const;
export type ResultQuestion = (typeof ResultQuestion)[keyof typeof ResultQuestion];
/** Period in apps/api/src/period.ts. */
export const ResultPeriod = {
  month: 'month',
  lastMonth: 'last_month',
  last90: 'last_90_days',
} as const;
export type ResultPeriod = (typeof ResultPeriod)[keyof typeof ResultPeriod];

export const lookSchema = z
  .object({
    at: z
      .enum(LookAt)
      .describe(
        'booked: quem está marcado; free: horários livres; waitlist: fila; waiting: quem espera resposta; talk: abrir a conversa de alguém; charges: cobranças; packages: sessões que restam; results: números do consultório',
      ),
    fromDay: z.string().describe('AAAA-MM-DD'),
    toDay: z.string().describe('AAAA-MM-DD, último dia, incluído; até 7 dias'),
    serviceId: z.string().nullable().describe('free: o id do serviço, se ele disse'),
    who: z
      .string()
      .nullable()
      .describe('talk, charges, packages: o nome ou telefone como ele escreveu, se disse'),
    question: z.enum(ResultQuestion).nullable().describe('results: qual pergunta'),
    period: z.enum(ResultPeriod).nullable().describe('results: null é este mês'),
  })
  .nullable()
  .describe(
    'para mostrar agenda, conversas, cobranças, pacotes ou resultados; null quando ele não pediu para ver',
  );
export type Look = NonNullable<z.infer<typeof lookSchema>>;

const NO_LOOK = { serviceId: null, who: null, question: null, period: null };
const QUESTIONS: ReadonlySet<unknown> = new Set(Object.values(ResultQuestion));
const NO_DAY = '';

/**
 * What the model gets wrong now and then: a field left out reads as null, like in the changes; no
 * day where only the agenda needs one; and the question itself written in `at`.
 */
export function withLookBlanks(raw: unknown): unknown {
  if (!(raw instanceof Object)) return null;
  const look: Record<string, unknown> = { ...NO_LOOK, ...Object.fromEntries(Object.entries(raw)) };
  const { at, fromDay, toDay } = look;
  const asked = QUESTIONS.has(at) ? { at: LookAt.results, question: at } : {};
  return { ...look, fromDay: fromDay ?? NO_DAY, toDay: toDay ?? NO_DAY, ...asked };
}

export interface ChatList {
  title: string;
  lines: string[];
}

export const lookDays = ({ fromDay, toDay }: Pick<Look, 'fromDay' | 'toDay'>): string[] =>
  daysBetween(fromDay, toDay < fromDay ? fromDay : toDay, MAX_LOOK_DAYS);

export const bookedLists = (days: readonly string[], { visits }: ConfigState): ChatList[] =>
  days.map((day) => {
    const lines = visits
      .filter((visit) => visit.day === day)
      .map(({ time, who, service }) => `${time} · ${who} · ${service}`);
    return { title: dayName(day), lines: lines.length > 0 ? lines : ['Ninguém marcado.'] };
  });

export const freeList = (day: string, free: readonly FreeTime[]): ChatList => ({
  title: dayName(day),
  lines: [free.length > 0 ? timesText(free) : 'Nenhum horário livre.'],
});

export const waitlistList = ({ waitlist }: ConfigState): ChatList => ({
  title: 'Lista de espera',
  lines:
    waitlist.length > 0
      ? waitlist.map(({ who, service }) => `${who} · ${service}`)
      : ['Ninguém na fila.'],
});
