import { describe, expect, it } from 'vitest';
import { FakeCalendar } from './fake.ts';
import { GoogleCalendar } from './google.ts';
import { CalendarError } from './types.ts';

// H-176: the event list the reconciliation reads. Whole or not at all.

const RANGE = {
  calendarId: 'cal',
  from: new Date('2027-01-04T00:00:00Z'),
  to: new Date('2027-02-04T00:00:00Z'),
};
const timed = (id: string, hour: number, extra: object = {}) => ({
  id,
  start: { dateTime: `2027-01-05T${String(hour).padStart(2, '0')}:00:00Z` },
  end: { dateTime: `2027-01-05T${String(hour + 1).padStart(2, '0')}:00:00Z` },
  ...extra,
});

function provider(pages: object[]) {
  const urls: string[] = [];
  const send: typeof fetch = (input) => {
    urls.push(input instanceof Request ? input.url : input.toString());
    const body = pages[urls.length - 1] ?? pages.at(-1);
    return Promise.resolve(new Response(JSON.stringify(body)));
  };
  return {
    google: new GoogleCalendar({ getAccessToken: () => Promise.resolve('t'), fetch: send }),
    urls,
  };
}

describe('GoogleCalendar.listEvents', () => {
  it('asks for deleted events and follows the pages', async () => {
    const { google, urls } = provider([
      { items: [timed('a', 9)], nextPageToken: 'p2' },
      { items: [timed('b', 10, { transparency: 'transparent' })] },
    ]);
    const events = await google.listEvents(RANGE);
    expect(events.map((e) => [e.id, e.transparent])).toEqual([
      ['a', false],
      ['b', true],
    ]);
    expect(urls[0]).toContain('showDeleted=true');
    expect(urls[1]).toContain('pageToken=p2');
  });

  it('keeps a deleted event even without times, and skips an all-day event', async () => {
    const { google } = provider([
      {
        items: [
          { id: 'gone', status: 'cancelled', start: {}, end: {} },
          { id: 'allday', start: { date: '2027-01-05' }, end: { date: '2027-01-06' } },
        ],
      },
    ]);
    const events = await google.listEvents(RANGE);
    expect(events).toMatchObject([{ id: 'gone', cancelled: true }]);
  });

  it('refuses a list it cannot read whole (never a partial list)', async () => {
    const endless = provider([{ items: [], nextPageToken: 'more' }]);
    await expect(endless.google.listEvents(RANGE)).rejects.toBeInstanceOf(CalendarError);
    const broken = provider([{ unexpected: true }]);
    await expect(broken.google.listEvents(RANGE)).rejects.toBeInstanceOf(CalendarError);
  });
});

describe('FakeCalendar.listEvents', () => {
  const event = {
    id: 'ev1',
    summary: 'x',
    startsAt: new Date('2027-01-05T12:00:00Z'),
    endsAt: new Date('2027-01-05T13:00:00Z'),
    timeZone: 'UTC',
  };

  it('lists ours, the others busy time, and deleted ids as cancelled', async () => {
    const fake = new FakeCalendar();
    await fake.insert({ calendarId: 'c', event });
    fake.externalBusy = [{ start: event.startsAt, end: event.endsAt }];
    await fake.delete({ calendarId: 'c', eventId: event.id });
    const events = await fake.listEvents(RANGE);
    expect(events.map((e) => [e.id, e.cancelled])).toEqual([
      ['external0', false],
      ['ev1', true],
    ]);
  });

  it('an insert never revives a deleted id (like the 409), an update does', async () => {
    const fake = new FakeCalendar();
    await fake.insert({ calendarId: 'c', event });
    await fake.delete({ calendarId: 'c', eventId: event.id });
    await fake.insert({ calendarId: 'c', event });
    expect(fake.events.size).toBe(0);
    await fake.update({ calendarId: 'c', event });
    expect(fake.events.size).toBe(1);
    expect(fake.cancelledIds.size).toBe(0);
  });
});
