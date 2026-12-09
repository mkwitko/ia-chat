import { localParts, type Interval } from '@app/core';

// H-182 (live run of 09/12, fidelidade-a): the spread over 14 days listed Thursday's 8h and 14h
// only; the model said they were Thursday's times and refused the "15h" the person then asked for.
// When the day asked for has free times the spread left out, the result says so, in code.

const MORE_ON_THE_DAY =
  'O dia pedido tem mais horários livres do que estes. Se a pessoa quer esse dia, chame consultar_horarios de novo com apenas_esse_dia antes de listar os horários dele; não diga que estes são todos.';

const isDay = (date: Date, { day, timezone }: { day: string; timezone: string }): boolean => {
  const { year, month, day: date_ } = localParts(date, timezone);
  return [year, month, date_].join('-') === day.split('-').map(Number).join('-');
};

/** `{ instrucao }` when `free` holds more times on the requested day than `shown`; else nothing. */
export function moreOnTheDay(
  free: readonly Interval[],
  shown: readonly Interval[],
  {
    query,
    timezone,
  }: { query: { a_partir_de: string; apenas_esse_dia?: boolean | undefined }; timezone: string },
): { instrucao?: string } {
  if (query.apenas_esse_dia) return {};
  const on = (slots: readonly Interval[]) =>
    slots.filter((slot) => isDay(slot.start, { day: query.a_partir_de, timezone })).length;
  return on(shown) > 0 && on(free) > on(shown) ? { instrucao: MORE_ON_THE_DAY } : {};
}
