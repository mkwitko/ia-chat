import type { Interval } from '../agenda/slots.ts';

// Spec 05 / E-21: Google Calendar is the source of availability for the pilot. The agenda only
// needs four calls; everything else (channels, sync tokens) is deliberately not here.

export interface CalendarEvent {
  /** Deterministic from the appointment id (`eventIdFor`): a retried insert never duplicates. */
  id: string;
  summary: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
}

export interface CalendarRange {
  calendarId: string;
  from: Date;
  to: Date;
}

export interface TitledInterval extends Interval {
  /** Google's event id: H-224 links the event to a patient by it. */
  id: string;
  title: string;
  /** Google's event colour id ("1" to "11"); null when the event uses the calendar's colour. */
  color: string | null;
}

/** An event as Google lists it, for the reconciliation (H-176): ids and times only, no title. */
export interface ListedEvent {
  id: string;
  startsAt: Date;
  endsAt: Date;
  /** Deleted in Google (it still lists with showDeleted). */
  cancelled: boolean;
  /** Marked "free": it never makes the time busy. */
  transparent: boolean;
}

export interface CalendarProvider {
  /**
   * Busy intervals of the calendar inside the range (`freeBusy.query`), plus the all-day events
   * named as time off even when Google calls them free (H-267).
   */
  freeBusy(range: CalendarRange): Promise<Interval[]>;
  /**
   * Titles of the events inside the range, only to label the busy blocks on the panel's agenda
   * (owner, 02/12/2026). Never decides availability: `freeBusy` does.
   */
  eventTitles?(range: CalendarRange): Promise<TitledInterval[]>;
  /**
   * Every timed event in the range, deleted ones included, with its id (H-176). Throws when the
   * list cannot be read whole: a partial list would look like missing events.
   */
  listEvents?(range: CalendarRange): Promise<ListedEvent[]>;
  /** Idempotent: an event that already exists with this id counts as written. */
  insert(input: { calendarId: string; event: CalendarEvent }): Promise<void>;
  update(input: { calendarId: string; event: CalendarEvent }): Promise<void>;
  /** Idempotent: an event that is already gone counts as deleted. */
  delete(input: { calendarId: string; eventId: string }): Promise<void>;
}

/** The token was revoked or expired for good: the integration needs the user to reconnect. */
export class CalendarAuthError extends Error {}

/** Google failed or was unreachable; nothing says the token is bad. */
export class CalendarError extends Error {}
