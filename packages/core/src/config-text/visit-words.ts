import type { ConfigState, VisitRef } from './state.ts';
import { dayText, WEEKDAYS } from './words.ts';

// H-287: how the chat writes days, times and appointments of the agenda (pt-BR).

const TIME_START = 11;
const TIME_END = 16;
const DAY_END = 10;

/** "2027-01-08" and "15:00" of an instant, on the clinic's wall clock. */
export function localMoment(instant: string, timezone: string): { day: string; time: string } {
  // The Swedish locale writes "2027-01-08 15:00".
  const text = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(instant));
  return { day: text.slice(0, DAY_END), time: text.slice(TIME_START, TIME_END) };
}

/** A local day as a date at midnight UTC: only the calendar matters. */
const dateOf = (day: string): Date => new Date(`${day}T00:00:00Z`);

export const dayName = (day: string): string =>
  `${WEEKDAYS[dateOf(day).getUTCDay()] ?? ''}, ${dayText(day)}`;
export const momentText = ({ day, time }: { day: string; time: string }): string =>
  `${dayName(day)} às ${time}`;

/** The days from one to the other, both included. */
export function daysBetween(from: string, to: string, most: number): string[] {
  const days: string[] = [];
  for (let day = from; day <= to && days.length < most; day = nextDay(day)) days.push(day);
  return days;
}
const MS_PER_DAY = 86_400_000;
export const addDays = (day: string, count: number): string =>
  new Date(dateOf(day).getTime() + count * MS_PER_DAY).toISOString().slice(0, DAY_END);
const nextDay = (day: string): string => addDays(day, 1);

export const withWhom = ({ professionals }: ConfigState, id: string): string => {
  const name = professionals.find((one) => one.id === id)?.name;
  return name && professionals.length > 1 ? ` com ${name}` : '';
};
export const visitText = (visit: VisitRef, state: ConfigState): string =>
  `${momentText(visit)}, ${visit.service}${withWhom(state, visit.professionalId)}`;
