import { overlaps, type Interval } from '../agenda/slots.ts';
import {
  CalendarAuthError,
  CalendarError,
  type CalendarEvent,
  type CalendarProvider,
  type CalendarRange,
  type ListedEvent,
  type TitledInterval,
} from './types.ts';

export const FakeFailure = { auth: 'auth', down: 'down' } as const;
type FakeFailure = (typeof FakeFailure)[keyof typeof FakeFailure];

interface EventInput {
  calendarId: string;
  event: CalendarEvent;
}

/** In-memory provider for tests: no network. Failures are switched on by the test. */
export class FakeCalendar implements CalendarProvider {
  readonly events = new Map<string, CalendarEvent>();
  /** Intervals other calendar users have busy (outside our own events). */
  externalBusy: Interval[] = [];
  /** Titled events the professional created in Google (H-224 links them to a patient). */
  titled: TitledInterval[] = [];
  /** Ids deleted in Google: they still list as cancelled, like `showDeleted` does. */
  readonly cancelledIds = new Set<string>();
  /** `insert` calls that reached the provider, including repeats of the same id. */
  insertCalls = 0;
  failWith: FakeFailure | null = null;

  private check(): void {
    if (this.failWith === FakeFailure.auth) throw new CalendarAuthError(FakeFailure.auth);
    if (this.failWith === FakeFailure.down) throw new CalendarError(FakeFailure.down);
  }

  freeBusy({ from, to }: CalendarRange): Promise<Interval[]> {
    return Promise.resolve().then(() => {
      this.check();
      const own = [...this.events.values()].map((e) => ({ start: e.startsAt, end: e.endsAt }));
      const range = { start: from, end: to };
      return [...own, ...this.externalBusy].filter((busy) => overlaps(busy, range));
    });
  }

  eventTitles({ from, to }: CalendarRange): Promise<TitledInterval[]> {
    return Promise.resolve().then(() => {
      this.check();
      return this.titled.filter((event) => overlaps(event, { start: from, end: to }));
    });
  }

  listEvents({ from, to }: CalendarRange): Promise<ListedEvent[]> {
    return Promise.resolve().then(() => {
      this.check();
      const range = { start: from, end: to };
      const own = [...this.events.values()].map((e) => ({
        id: e.id,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        cancelled: false,
        transparent: false,
      }));
      const external = this.externalBusy.map((busy, index) => ({
        id: `external${String(index)}`,
        startsAt: busy.start,
        endsAt: busy.end,
        cancelled: false,
        transparent: false,
      }));
      const deleted = [...this.cancelledIds].map((id) => ({
        id,
        startsAt: from,
        endsAt: from,
        cancelled: true,
        transparent: false,
      }));
      return [...own, ...external, ...deleted].filter(
        (e) => e.cancelled || overlaps({ start: e.startsAt, end: e.endsAt }, range),
      );
    });
  }

  insert({ event }: EventInput): Promise<void> {
    return Promise.resolve().then(() => {
      this.insertCalls += 1;
      this.check();
      // Like Google: the id of a deleted event stays taken (409), it is not revived by an insert.
      if (!this.events.has(event.id) && !this.cancelledIds.has(event.id))
        this.events.set(event.id, event);
    });
  }

  update({ event }: EventInput): Promise<void> {
    return Promise.resolve().then(() => {
      this.check();
      this.cancelledIds.delete(event.id);
      this.events.set(event.id, event);
    });
  }

  delete({ eventId }: { calendarId: string; eventId: string }): Promise<void> {
    return Promise.resolve().then(() => {
      this.check();
      if (this.events.delete(eventId)) this.cancelledIds.add(eventId);
    });
  }
}
