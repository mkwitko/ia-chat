import { eventIdFor, type ListedEvent } from '@app/core';
import { AppointmentStatus, CalendarSyncState } from '@app/db';
import { describe, expect, it } from 'vitest';
import { Divergence, findDivergences, type AuditAppointment } from './divergence.ts';

// H-176: each way our agenda and Google can disagree, with no database.

const HOUR_MS = 3_600_000;
const NINE = new Date('2027-01-04T12:00:00Z');
const at = (hours: number) => new Date(NINE.getTime() + hours * HOUR_MS);

const appointment = (id: string, over: Partial<AuditAppointment> = {}): AuditAppointment => ({
  id,
  startsAt: NINE,
  endsAt: at(1),
  status: AppointmentStatus.scheduled,
  calendarSync: CalendarSyncState.synced,
  googleEventId: null,
  ...over,
});
const event = (id: string, over: Partial<ListedEvent> = {}): ListedEvent => ({
  id: eventIdFor(id),
  startsAt: NINE,
  endsAt: at(1),
  cancelled: false,
  transparent: false,
  ...over,
});
const A = '0192f5a0-1b2c-7d3e-8f40-123456789abc';
const run = (appointments: AuditAppointment[], events: ListedEvent[]) =>
  findDivergences({ appointments, events });

describe('findDivergences', () => {
  it('finds nothing when both sides agree', () => {
    expect(run([appointment(A)], [event(A)])).toEqual([]);
  });

  it("H-224: an adopted event is found by its stored id, never as someone else's", () => {
    const adopted = appointment(A, { googleEventId: 'pedro19h' });
    expect(run([adopted], [{ ...event(A), id: 'pedro19h' }])).toEqual([]);
  });

  it('event missing: never listed, or deleted in Google', () => {
    expect(run([appointment(A)], [])).toMatchObject([{ code: Divergence.eventMissing }]);
    const deleted = event(A, { cancelled: true });
    expect(run([appointment(A)], [deleted])).toMatchObject([{ code: Divergence.eventMissing }]);
  });

  it('a confirmed appointment counts as live', () => {
    const confirmed = appointment(A, { status: AppointmentStatus.confirmed });
    expect(run([confirmed], [])).toMatchObject([{ code: Divergence.eventMissing }]);
  });

  it('time moved: start or end differ', () => {
    expect(run([appointment(A)], [event(A, { startsAt: at(1), endsAt: at(2) })])).toMatchObject([
      { code: Divergence.timeMoved, appointmentId: A },
    ]);
    expect(run([appointment(A)], [event(A, { endsAt: at(2) })])).toMatchObject([
      { code: Divergence.timeMoved },
    ]);
  });

  it('cancelled by us but still in Google', () => {
    const cancelled = appointment(A, { status: AppointmentStatus.cancelled });
    expect(run([cancelled], [event(A)])).toMatchObject([
      { code: Divergence.cancelledStillInGoogle },
    ]);
    expect(run([cancelled], [event(A, { cancelled: true })])).toEqual([]);
    expect(run([cancelled], [])).toEqual([]);
  });

  it('a cancelled row whose removal is still being retried is not reported', () => {
    const retrying = appointment(A, {
      status: AppointmentStatus.cancelled,
      calendarSync: CalendarSyncState.failed,
    });
    expect(run([retrying], [event(A)])).toEqual([]);
  });

  it('only rows we synced are expected in Google', () => {
    for (const calendarSync of [CalendarSyncState.none, CalendarSyncState.failed])
      expect(run([appointment(A, { calendarSync })], [])).toEqual([]);
  });

  it('double booked: someone else busy event overlaps a live appointment', () => {
    const other = { id: 'personal', startsAt: at(0.5), endsAt: at(1.5) } as ListedEvent;
    const found = run(
      [appointment(A)],
      [event(A), { ...other, cancelled: false, transparent: false }],
    );
    expect(found).toMatchObject([{ code: Divergence.doubleBooked, appointmentId: A }]);
  });

  it('a free, deleted or merely adjacent event of someone else is not a double booking', () => {
    const base = { id: 'personal', cancelled: false, transparent: false };
    const free = { ...base, startsAt: at(0), endsAt: at(1), transparent: true };
    const gone = { ...base, startsAt: at(0), endsAt: at(1), cancelled: true };
    const next = { ...base, startsAt: at(1), endsAt: at(2) };
    expect(run([appointment(A)], [event(A), free, gone, next])).toEqual([]);
  });

  it('another of our own events never counts as someone else busy time', () => {
    const B = '0192f5a0-1b2c-7d3e-8f40-123456789abd';
    expect(run([appointment(A), appointment(B)], [event(A), event(B)])).toEqual([]);
  });

  it('a moved appointment can be both moved and double booked', () => {
    const other = {
      id: 'personal',
      startsAt: NINE,
      endsAt: at(1),
      cancelled: false,
      transparent: false,
    };
    const moved = event(A, { startsAt: at(5), endsAt: at(6) });
    expect(run([appointment(A)], [moved, other]).map((one) => one.code)).toEqual([
      Divergence.timeMoved,
      Divergence.doubleBooked,
    ]);
  });
});
