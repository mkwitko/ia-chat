// H-131: what a waitlist entry accepts, in the professional's words ("manhãs · seg e qua").

export interface WaitlistItem {
  id: string;
  serviceName: string;
  patientName: string | null;
  patientPhone: string | null;
  windowStart: string;
  windowEnd: string;
  /** H-131: what the client accepts; empty means any. */
  periods: WaitlistPeriod[];
  /** 0 = Sunday. */
  weekdays: number[];
  /** Joined the list: first come first. */
  since: string;
  /** The slot an open offer holds for them now. */
  offer: { startsAt: string; expiresAt: string } | null;
}
export type WaitlistPeriod = 'morning' | 'afternoon' | 'evening';

const PERIOD_LABEL: Readonly<Record<WaitlistPeriod, string>> = {
  morning: 'manhãs',
  afternoon: 'tardes',
  evening: 'noites',
};
/** Index = weekday, 0 = Sunday. */
const DAY_LABEL = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
const AND = ' e ';
const COMMA = ', ';
const SEPARATOR = ' · ';

/** "a, b e c". */
function joined(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(COMMA)}${AND}${words.at(-1) ?? ''}`;
}

/** Empty when the client takes any period and any day. */
export function acceptsLabel(item: Pick<WaitlistItem, 'periods' | 'weekdays'>): string {
  const periods = joined(item.periods.map((period) => PERIOD_LABEL[period]));
  const days = joined(item.weekdays.toSorted((a, b) => a - b).map((day) => DAY_LABEL[day] ?? ''));
  return [periods, days].filter(Boolean).join(SEPARATOR);
}

/** The list with `value` added, or removed when it was there (a chip pressed). */
export function toggled<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((own) => own !== value) : [...list, value];
}
