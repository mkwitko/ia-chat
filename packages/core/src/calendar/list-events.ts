import * as z from 'zod';
import { CalendarError, type CalendarRange, type ListedEvent } from './types.ts';

// H-176: `events.list` with `showDeleted`, whole or not at all. A partial list would make events
// that sit on page 2 look "missing", and the reconciliation would raise false alarms.

const EVENT_TIME = z.object({ dateTime: z.string().optional(), date: z.string().optional() });
const listReply = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      status: z.string().optional(),
      transparency: z.string().optional(),
      start: EVENT_TIME,
      end: EVENT_TIME,
    }),
  ),
  nextPageToken: z.string().optional(),
});
type ListItem = z.infer<typeof listReply>['items'][number];

const CANCELLED = 'cancelled';
const TRANSPARENT = 'transparent';
const PAGE_SIZE = '250';
const FIELDS = 'nextPageToken,items(id,status,transparency,start,end)';
/** 20 pages of 250: a calendar bigger than that is not read, rather than read in part. */
const MAX_PAGES = 20;
const TOO_MANY_EVENTS = 'google calendar has too many events to list';
const BAD_REPLY = 'google calendar sent an unreadable reply';

/** Timed events only: an all-day event has no clock time to compare (ponytail: add when needed). */
function toListed(item: ListItem): ListedEvent[] {
  const start = item.start.dateTime;
  const end = item.end.dateTime;
  const cancelled = item.status === CANCELLED;
  // A deleted event may come without its times: it only matters that it is gone.
  if (!cancelled && (!start || !end)) return [];
  return [
    {
      id: item.id,
      startsAt: new Date(start ?? 0),
      endsAt: new Date(end ?? 0),
      cancelled,
      transparent: item.transparency === TRANSPARENT,
    },
  ];
}

/** `readPage` GETs a path under the Calendar API and returns the reply's JSON. */
export async function listAllEvents(
  readPage: (path: string) => Promise<unknown>,
  { calendarId, from, to }: CalendarRange,
): Promise<ListedEvent[]> {
  const events: ListedEvent[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: 'true',
      showDeleted: 'true',
      maxResults: PAGE_SIZE,
      fields: FIELDS,
      ...(pageToken ? { pageToken } : {}),
    });
    const parsed = listReply.safeParse(
      await readPage(`/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`),
    );
    if (!parsed.success) throw new CalendarError(BAD_REPLY);
    events.push(...parsed.data.items.flatMap(toListed));
    pageToken = parsed.data.nextPageToken;
    if (!pageToken) return events;
  }
  throw new CalendarError(TOO_MANY_EVENTS);
}
