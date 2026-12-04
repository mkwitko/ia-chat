import { CalendarAuthError, type CalendarProvider, type Interval } from '@app/core';
import { AgendaError, AgendaFailure } from '../agenda/types.ts';

/** A professional's connected calendar, ready to call. Absent (undefined) means "our rules only". */
export interface CalendarLink {
  provider: CalendarProvider;
  calendarId: string;
  /** Told about every failed call; marks the integration when the token is dead for good. */
  onFailure: (error: unknown) => Promise<void>;
}

/** One professional's Google connection, as the panel addresses it. */
export interface CalendarOwner {
  tenantId: string;
  professionalId: string;
}

/** H-45: each professional's connected calendar; undefined for one without Google. */
export type Calendars = (professionalId: string) => CalendarLink | undefined;

/** Null when no professional of the tenant has connected Google. */
export type CalendarResolver = (tenantId: string) => Promise<Calendars | null>;

/**
 * Busy intervals of the connected calendar, or none without one. A calendar that cannot be read
 * must not look free (spec 05, A-13): the caller gets `calendarUnavailable` and offers nothing.
 * A transient failure (timeout, 5xx) is read once more first (H-86); a dead token is not retried.
 */
export async function externalBusyOf(
  link: CalendarLink | undefined,
  range: { from: Date; to: Date },
): Promise<Interval[]> {
  if (!link) return [];
  const read = () => link.provider.freeBusy({ calendarId: link.calendarId, ...range });
  try {
    return await read().catch((error: unknown) => {
      if (error instanceof CalendarAuthError) throw error;
      return read();
    });
  } catch (error) {
    await link.onFailure(error);
    throw new AgendaFailure(AgendaError.calendarUnavailable);
  }
}
