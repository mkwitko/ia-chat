import { type Interval, localParts, MINUTES_PER_DAY, MS_PER_MINUTE, zonedToUtc } from '@app/core';

// The window and the notes of `consultar_horarios` (agenda-availability.ts).

const EARLY_MORNING_END = 600;
const NOON = 720;
const EARLY_AFTERNOON_END = 900;
const EVENING = 1_080;

/** H-274: the turn the person prefers, down to its beginning or end. */
export const Period = {
  morning: 'manha',
  earlyMorning: 'comeco_da_manha',
  lateMorning: 'fim_da_manha',
  afternoon: 'tarde',
  earlyAfternoon: 'comeco_da_tarde',
  lateAfternoon: 'fim_da_tarde',
  evening: 'noite',
} as const;
export type Period = (typeof Period)[keyof typeof Period];

/** Local minutes of the day, [from, to). */
const RANGE: Readonly<Record<Period, readonly [number, number]>> = {
  [Period.morning]: [0, NOON],
  [Period.earlyMorning]: [0, EARLY_MORNING_END],
  [Period.lateMorning]: [EARLY_MORNING_END, NOON],
  [Period.afternoon]: [NOON, EVENING],
  [Period.earlyAfternoon]: [NOON, EARLY_AFTERNOON_END],
  [Period.lateAfternoon]: [EARLY_AFTERNOON_END, EVENING],
  [Period.evening]: [EVENING, MINUTES_PER_DAY],
};
/** The whole turn, when its beginning or end has nothing free. */
const WHOLE: Readonly<Partial<Record<Period, Period>>> = {
  [Period.earlyMorning]: Period.morning,
  [Period.lateMorning]: Period.morning,
  [Period.earlyAfternoon]: Period.afternoon,
  [Period.lateAfternoon]: Period.afternoon,
};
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

/** The slots of the turn asked for; with none at its beginning or end, the whole turn. */
export function inPeriod<T extends Interval>(
  slots: readonly T[],
  { timezone, period }: { timezone: string; period: Period | undefined },
): readonly T[] {
  if (!period) return slots;
  const within = (wanted: Period) => {
    const [from, to] = RANGE[wanted];
    return slots.filter(({ start }) => {
      const { minuteOfDay } = localParts(start, timezone);
      return minuteOfDay >= from && minuteOfDay < to;
    });
  };
  const found = within(period);
  const whole = WHOLE[period];
  return found.length === 0 && whole ? within(whole) : found;
}
