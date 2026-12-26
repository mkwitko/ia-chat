import * as z from 'zod';
import type { Interval } from '../agenda/slots.ts';
import { zonedToUtc } from '../agenda/zoned.ts';
import { isDayOff, mergeIntervals } from './day-off.ts';
import { listAllEvents } from './list-events.ts';
import {
  CalendarAuthError,
  CalendarError,
  type CalendarEvent,
  type CalendarProvider,
  type CalendarRange,
  type ListedEvent,
  type TitledInterval,
} from './types.ts';

// Google Calendar API v3 over fetch (spec 05, E-21). Request shapes follow
// developers.google.com/workspace/calendar/api/v3/reference.

const API = 'https://www.googleapis.com/calendar/v3';
const REQUEST_TIMEOUT_MS = 4_000;
const Status = { unauthorized: 401, notFound: 404, conflict: 409, gone: 410 } as const;
const HTTP_ERROR = 'google calendar request failed';
const BAD_REPLY = 'google calendar sent an unreadable reply';
const FAILED_CALENDAR = 'google calendar could not read the calendar';

const busyReply = z.object({
  calendars: z.record(
    z.string(),
    z.object({
      busy: z.array(
        z.object({
          start: z.iso.datetime({ offset: true }),
          end: z.iso.datetime({ offset: true }),
        }),
      ),
      errors: z.array(z.unknown()).optional(),
    }),
  ),
});

const EVENT_TIME = z.object({ dateTime: z.string().optional(), date: z.string().optional() });
const eventsReply = z.object({
  /** The calendar's own zone: an all-day event is a date there, not a UTC midnight. */
  timeZone: z.string().default('UTC'),
  items: z.array(
    z.object({
      id: z.string(),
      summary: z.string().optional(),
      colorId: z.string().optional(),
      transparency: z.string().optional(),
      start: EVENT_TIME,
      end: EVENT_TIME,
    }),
  ),
});
const TRANSPARENT = 'transparent';
const CONFIRMED = 'confirmed';
/** Google's largest page. */
// ponytail: one page; past 2500 events in the range a day off could be missed.
const MAX_EVENTS = '2500';
const EVENT_FIELDS = 'timeZone,items(id,summary,colorId,transparency,start,end)';

function instantOf(at: z.infer<typeof EVENT_TIME>, timeZone: string): Date | null {
  if (at.dateTime) return new Date(at.dateTime);
  const [year, month, day] = (at.date ?? '').split('-').map(Number);
  return year && month && day ? zonedToUtc({ year, month, day }, 0, timeZone) : null;
}

export interface GoogleCalendarOptions {
  /** Returns a valid access token (refreshing it when needed). Throws CalendarAuthError if revoked. */
  getAccessToken: () => Promise<string>;
  fetch?: typeof fetch;
}

interface Call {
  method: string;
  path: string;
  body?: unknown;
  /** Statuses that count as success (idempotent retries). */
  accept?: number[];
}

export class GoogleCalendar implements CalendarProvider {
  private readonly options: GoogleCalendarOptions;

  constructor(options: GoogleCalendarOptions) {
    this.options = options;
  }

  /** Google's busy times plus the days off it calls free (H-267). Either read failing is a failure. */
  async freeBusy(range: CalendarRange): Promise<Interval[]> {
    const [busy, events] = await Promise.all([this.busyTimes(range), this.events(range)]);
    const off = events.filter((one) => one.dayOff).map(({ start, end }) => ({ start, end }));
    return off.length > 0 ? mergeIntervals([...busy, ...off]) : busy;
  }

  private async busyTimes({ calendarId, from, to }: CalendarRange): Promise<Interval[]> {
    const body = {
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      items: [{ id: calendarId }],
    };
    const reply = await this.call({ method: 'POST', path: '/freeBusy', body });
    const parsed = busyReply.safeParse(await reply.json());
    const entry = parsed.success ? parsed.data.calendars[calendarId] : undefined;
    if (!entry) throw new CalendarError(BAD_REPLY);
    // A calendar that could not be read must never look free.
    if (entry.errors?.length) throw new CalendarError(FAILED_CALENDAR);
    return entry.busy.map((one) => ({ start: new Date(one.start), end: new Date(one.end) }));
  }

  async eventTitles(range: CalendarRange): Promise<TitledInterval[]> {
    // A free ("transparent") event never shows as busy, so it labels nothing; a day off does.
    return (await this.events(range))
      .filter((one) => !one.free || one.dayOff)
      .map(({ id, start, end, title, color }) => ({ id, start, end, title, color }));
  }

  /** The titled events in the range. `dayOff`: a whole day named as time off, free or not. */
  private async events({ calendarId, from, to }: CalendarRange) {
    const params = new URLSearchParams({
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: 'true',
      maxResults: MAX_EVENTS,
      fields: EVENT_FIELDS,
    });
    const path = `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
    const reply = await this.call({ method: 'GET', path });
    const parsed = eventsReply.safeParse(await reply.json());
    if (!parsed.success) throw new CalendarError(BAD_REPLY);
    const { items, timeZone } = parsed.data;
    return items.flatMap((item) => {
      const start = instantOf(item.start, timeZone);
      const end = instantOf(item.end, timeZone);
      const title = item.summary;
      if (!title || !start || !end) return [];
      const free = item.transparency === TRANSPARENT;
      const dayOff = !item.start.dateTime && isDayOff(title);
      return [{ id: item.id, start, end, title, color: item.colorId ?? null, free, dayOff }];
    });
  }

  listEvents(range: CalendarRange): Promise<ListedEvent[]> {
    return listAllEvents(async (path) => (await this.call({ method: 'GET', path })).json(), range);
  }

  async insert({ calendarId, event }: { calendarId: string; event: CalendarEvent }): Promise<void> {
    const path = `/calendars/${encodeURIComponent(calendarId)}/events`;
    await this.call({ method: 'POST', path, body: toBody(event), accept: [Status.conflict] });
  }

  async update({ calendarId, event }: { calendarId: string; event: CalendarEvent }): Promise<void> {
    const path = `/calendars/${encodeURIComponent(calendarId)}/events/${event.id}`;
    // A deleted event keeps its id (an insert answers 409): confirming it restores it (H-176).
    await this.call({ method: 'PATCH', path, body: { ...toBody(event), status: CONFIRMED } });
  }

  async delete({ calendarId, eventId }: { calendarId: string; eventId: string }): Promise<void> {
    const path = `/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`;
    await this.call({ method: 'DELETE', path, accept: [Status.notFound, Status.gone] });
  }

  private async call({ method, path, body, accept = [] }: Call): Promise<Response> {
    const token = await this.options.getAccessToken();
    const send = this.options.fetch ?? fetch;
    const reply = await send(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).catch((cause: unknown) => {
      throw new CalendarError(HTTP_ERROR, { cause });
    });
    if (reply.ok || accept.includes(reply.status)) return reply;
    if (reply.status === Status.unauthorized) throw new CalendarAuthError(HTTP_ERROR);
    throw new CalendarError(`${HTTP_ERROR} (${String(reply.status)})`);
  }
}

function toBody(event: CalendarEvent) {
  return {
    id: event.id,
    summary: event.summary,
    start: { dateTime: event.startsAt.toISOString(), timeZone: event.timeZone },
    end: { dateTime: event.endsAt.toISOString(), timeZone: event.timeZone },
  };
}
