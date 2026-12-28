import * as z from 'zod';
import type { ConfigState } from './state.ts';
import { timesText, type FreeTime } from './visit-changes.ts';
import { dayName, daysBetween } from './visit-words.ts';

// H-287: "quem vem hoje?", "que horários tenho livres sexta?". The model only says which days;
// the code writes the answer from the agenda, shown apart from the reply so that it is not sent
// back to the model with the conversation.

export const LookAt = { booked: 'booked', free: 'free', waitlist: 'waitlist' } as const;
export type LookAt = (typeof LookAt)[keyof typeof LookAt];
export const MAX_LOOK_DAYS = 7;

export const lookSchema = z
  .object({
    at: z.enum(LookAt).describe('booked: quem está marcado; free: horários livres; waitlist: fila'),
    fromDay: z.string().describe('AAAA-MM-DD'),
    toDay: z.string().describe('AAAA-MM-DD, último dia, incluído; até 7 dias'),
    serviceId: z.string().nullable().describe('free: o id do serviço, se ele disse'),
  })
  .nullable()
  .describe('para mostrar a agenda; null quando ele não pediu para ver');
export type Look = NonNullable<z.infer<typeof lookSchema>>;

export interface ChatList {
  title: string;
  lines: string[];
}

export const lookDays = ({ fromDay, toDay }: Look): string[] =>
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
