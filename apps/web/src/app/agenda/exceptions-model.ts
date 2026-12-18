// Spec 05, "Dias sob consulta e horários por data": the set the panel edits and saves whole.

export interface DateHours {
  date: string;
  windows: { start: string; end: string }[];
}

export interface Exceptions {
  /** Weekdays on request (0 = Sunday). */
  weekdays: number[];
  /** Local `YYYY-MM-DD` on request. */
  dates: string[];
  overrides: DateHours[];
}

export const EMPTY_EXCEPTIONS: Exceptions = { weekdays: [], dates: [], overrides: [] };

export const toggled = (list: readonly number[], value: number): number[] =>
  list.includes(value) ? list.filter((one) => one !== value) : [...list, value];

/** A date joins the on-request list once, in order; a date with its own hours leaves that list. */
export function withDateOnRequest(set: Exceptions, date: string): Exceptions {
  if (!date || set.dates.includes(date)) return set;
  return {
    ...set,
    dates: [...set.dates, date].toSorted((a, b) => a.localeCompare(b)),
    overrides: set.overrides.filter((one) => one.date !== date),
  };
}

/** One window for a date replaces what that date had; the date leaves the on-request list. */
export function withDateHours(set: Exceptions, hours: DateHours): Exceptions {
  const [window] = hours.windows;
  if (!hours.date || !window || window.start >= window.end) return set;
  return {
    ...set,
    dates: set.dates.filter((one) => one !== hours.date),
    overrides: [...set.overrides.filter((one) => one.date !== hours.date), hours].toSorted((a, b) =>
      a.date.localeCompare(b.date),
    ),
  };
}

export const withoutDate = (set: Exceptions, date: string): Exceptions => ({
  ...set,
  dates: set.dates.filter((one) => one !== date),
  overrides: set.overrides.filter((one) => one.date !== date),
});
