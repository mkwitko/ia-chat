import { localParts, MINUTES_PER_DAY, MS_PER_MINUTE, zonedToUtc } from '@app/core';

// The window and the notes of `consultar_horarios` (agenda-availability.ts).

export const Period = { morning: 'manha', afternoon: 'tarde', evening: 'noite' } as const;
const NOON_MINUTE = 720;
const EVENING_MINUTE = 1_080;
export const ONE_DAY = 1;

/**
 * H-119 (lab horario-inexistente, so-interrogacao): a day with nothing free ("domingo 7h",
 * "sábado") ended the turn with no option; the next days come back instead, with the note.
 */
const DAY_FULL =
  'O dia pedido não tem horário livre. Diga isso e ofereça estas opções dos próximos dias, sem perguntar o serviço de novo.';

/** H-273: a couple needs two consecutive slots; the day may still have single ones. */
const NO_PAIR_THAT_DAY =
  'O dia pedido não tem dois horários seguidos livres. Diga isso e ofereça estas opções dos próximos dias.';
export const NO_PAIR =
  'Não há dois horários seguidos livres no período. Diga isso e consulte de novo sem para_duas_pessoas para oferecer um horário separado a cada pessoa.';

/** Spec 05: a day the professional arranges case by case offers no slot and is never invented. */
export const ON_REQUEST =
  'O profissional combina esse dia caso a caso, por isso não há horário para oferecer. Diga isso, sem inventar horário. Se a pessoa quiser esse dia mesmo assim, use transferir_para_humano; senão ofereça estas opções de outros dias.';

/** Why the day asked for offers nothing. */
export const fullDayNote = (forTwo: boolean | undefined): string =>
  forTwo ? NO_PAIR_THAT_DAY : DAY_FULL;

interface WindowOptions {
  timezone: string;
  now: Date;
  days: number;
}

/** H-91: `days` from the local midnight of `day` (from now, if later); one day ends at midnight. */
export function searchWindow(day: string, { timezone, now, days }: WindowOptions) {
  const [year = 0, month = 0, date = 0] = day.split('-').map(Number);
  const start = zonedToUtc({ year, month, day: date }, 0, timezone);
  const from = start > now ? start : now;
  const base = days === ONE_DAY ? start : from;
  return { from, to: new Date(base.getTime() + days * MINUTES_PER_DAY * MS_PER_MINUTE) };
}

export function periodMatches(start: Date, timezone: string, period: string | undefined): boolean {
  if (!period) return true;
  const { minuteOfDay } = localParts(start, timezone);
  if (period === Period.morning) return minuteOfDay < NOON_MINUTE;
  if (period === Period.afternoon)
    return minuteOfDay >= NOON_MINUTE && minuteOfDay < EVENING_MINUTE;
  return minuteOfDay >= EVENING_MINUTE;
}
