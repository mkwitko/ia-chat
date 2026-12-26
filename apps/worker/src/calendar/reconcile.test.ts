import { randomUUID } from 'node:crypto';
import { FakeCalendar, FakeFailure, eventIdFor } from '@app/core';
import {
  AppointmentCreator,
  bookAppointment,
  cancelAppointment,
  CalendarSyncState,
  createDb,
  MAX_CALENDAR_ATTEMPTS,
  type CalendarLink,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CALENDAR_NOTICE, sweepCalendars } from './reconcile.ts';

// JOR-01 (H-124): `calendar_sync = failed` is tried again every 15 minutes, at most 3 times;
// then the professional is told once. The patient never heard "confirmado". Fake Google.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let tenantId = '';
let contactId = '';
let serviceId = '';
let google = new FakeCalendar();
const link = (): CalendarLink => ({
  provider: google,
  calendarId: 'atendimentos',
  onFailure: () => Promise.resolve(),
});
const deliver = vi.fn(() => Promise.resolve());

beforeEach(async () => {
  google = new FakeCalendar();
  deliver.mockClear();
  const tenant = await db.client.tenant.create({
    data: { name: 'Reconciliação (fictício)', slug: `cr-${randomUUID()}` },
  });
  tenantId = tenant.id;
  ({ contactId, serviceId } = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    return { contactId: contact.id, serviceId: service.id };
  }));
});

const GOOGLE_DOWN = 'google down';

/** A booking whose event Google refused: the row stays with calendar_sync = failed. */
async function failedBooking() {
  const insert = vi.spyOn(google, 'insert').mockRejectedValue(new Error(GOOGLE_DOWN));
  await bookAppointment(db, {
    tenantId,
    contactId,
    serviceId,
    startsAt: MONDAY_9,
    key: randomUUID(),
    createdBy: AppointmentCreator.ai,
    now: NOW,
    calendar: link,
  });
  const row = await db.withTenant(tenantId, (tx) => tx.appointment.findFirstOrThrow());
  return { row, insert };
}

const sweep = () =>
  sweepCalendars({ db, resolver: () => Promise.resolve(link), deliver, onlyTenantId: tenantId });
const rowOf = (id: string) =>
  db.withTenant(tenantId, (tx) => tx.appointment.findUniqueOrThrow({ where: { id } }));

describe('calendar reconcile', () => {
  it('a failed booking reaches Google on the next try', async () => {
    const { row, insert } = await failedBooking();
    expect(row.calendarSync).toBe(CalendarSyncState.failed);
    insert.mockRestore();
    expect(await sweep()).toMatchObject({ synced: 1, failed: 0, exhausted: 0 });
    const after = await rowOf(row.id);
    expect(after.calendarSync).toBe(CalendarSyncState.synced);
    expect(after.googleEventId).toBe(eventIdFor(row.id));
    expect(google.events.has(eventIdFor(row.id))).toBe(true);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('stops after 3 tries and tells the professional once', async () => {
    const { row, insert } = await failedBooking();
    for (let run = 1; run < MAX_CALENDAR_ATTEMPTS; run += 1)
      expect(await sweep()).toMatchObject({ failed: 1, exhausted: 0 });
    expect(await sweep()).toMatchObject({ failed: 0, exhausted: 1 });
    expect((await rowOf(row.id)).calendarAttempts).toBe(MAX_CALENDAR_ATTEMPTS);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith(tenantId, CALENDAR_NOTICE, expect.anything());
    const calls = insert.mock.calls.length;
    expect(await sweep()).toMatchObject({ synced: 0, failed: 0, exhausted: 0 });
    expect(insert.mock.calls).toHaveLength(calls);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('a cancelled appointment whose event could not be deleted is deleted on the next try', async () => {
    google.failWith = null;
    const booked = await bookAppointment(db, {
      tenantId,
      contactId,
      serviceId,
      startsAt: MONDAY_9,
      key: randomUUID(),
      createdBy: AppointmentCreator.ai,
      now: NOW,
      calendar: link,
    });
    if (!booked.ok) throw new Error('setup booking failed');
    google.failWith = FakeFailure.down;
    await cancelAppointment(db, {
      tenantId,
      contactId,
      appointmentId: booked.value.id,
      now: NOW,
      calendar: link,
    });
    expect((await rowOf(booked.value.id)).calendarSync).toBe(CalendarSyncState.failed);
    google.failWith = null;
    expect(await sweep()).toMatchObject({ synced: 1 });
    expect((await rowOf(booked.value.id)).calendarSync).toBe(CalendarSyncState.none);
    expect(google.events.size).toBe(0);
  });

  it('a tenant that throws is reported and does not stop the sweep', async () => {
    await failedBooking();
    const failed = vi.fn();
    const result = await sweepCalendars({
      db,
      resolver: () => Promise.reject(new Error(GOOGLE_DOWN)),
      deliver,
      failed,
      onlyTenantId: tenantId,
    });
    expect(result).toMatchObject({ synced: 0 });
    expect(failed).toHaveBeenCalledWith(tenantId, expect.any(Error));
  });

  it('a tenant without a connected calendar is skipped', async () => {
    await failedBooking();
    const none = await sweepCalendars({
      db,
      resolver: () => Promise.resolve(null),
      deliver,
      onlyTenantId: tenantId,
    });
    expect(none).toMatchObject({ synced: 0, failed: 0, exhausted: 0 });
  });
});
