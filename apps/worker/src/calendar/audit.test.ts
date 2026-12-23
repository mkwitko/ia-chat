import { randomUUID } from 'node:crypto';
import { eventIdFor, FakeCalendar, FakeFailure } from '@app/core';
import {
  AppointmentCreator,
  bookAppointment,
  cancelAppointment,
  createDb,
  ScheduledMessageState,
  TenantStatus,
  type CalendarLink,
  type CalendarResolver,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditCalendars } from './audit.ts';

// H-176 with the database and the fake Google: each divergence is stored (and pushed once), a bad
// read changes nothing, the one repair is bounded, and tenants never mix.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const MONDAY_10 = new Date('2027-01-04T13:00:00Z');
const HOUR_MS = 3_600_000;
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

interface Clinic {
  tenantId: string;
  contactId: string;
  serviceId: string;
  google: FakeCalendar;
}

let clinic: Clinic;
const deliver = vi.fn(() => Promise.resolve());
const alert = vi.fn();
const link = (google: FakeCalendar): CalendarLink => ({
  provider: google,
  calendarId: 'atendimentos',
  onFailure: () => Promise.resolve(),
});
const resolverOf =
  (google: FakeCalendar | null): CalendarResolver =>
  () =>
    Promise.resolve(google ? () => link(google) : null);
const audit = (target: Clinic = clinic, google: FakeCalendar | null = target.google) =>
  auditCalendars(
    { db, resolver: resolverOf(google), deliver, alert, onlyTenantId: target.tenantId },
    NOW,
  );

async function makeClinic(): Promise<Clinic> {
  const tenant = await db.client.tenant.create({
    data: { name: 'Auditoria (fictício)', slug: `au-${randomUUID()}`, status: TenantStatus.active },
  });
  const tenantId = tenant.id;
  const ids = await db.withTenant(tenantId, async (tx) => {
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
  });
  return { tenantId, ...ids, google: new FakeCalendar() };
}

async function book(target: Clinic, startsAt: Date) {
  const result = await bookAppointment(db, {
    tenantId: target.tenantId,
    contactId: target.contactId,
    serviceId: target.serviceId,
    startsAt,
    key: randomUUID(),
    createdBy: AppointmentCreator.ai,
    now: NOW,
    calendar: () => link(target.google),
  });
  if (!result.ok) throw new Error('booking failed');
  return result.value.id;
}

const findings = (target: Clinic = clinic) =>
  db.withTenant(target.tenantId, (tx) =>
    tx.diagnosis.findMany({ orderBy: { firstSeenAt: 'asc' } }),
  );
const active = async (target: Clinic = clinic) =>
  (await findings(target)).filter((row) => row.resolvedAt === null);
const codes = async (target: Clinic = clinic) =>
  (await active(target))
    .map((row) => (row.detail as { code: string }).code)
    .sort((a, b) => a.localeCompare(b));

beforeEach(async () => {
  deliver.mockClear();
  alert.mockClear();
  clinic = await makeClinic();
});

const PAST = new Date(Date.UTC(2020, 0, 1));

describe('calendar audit: divergences', () => {
  it('finds nothing when our agenda and Google agree', async () => {
    await book(clinic, MONDAY_9);
    expect(await audit()).toMatchObject({ tenants: 1, divergences: 0, repaired: 0, skipped: 0 });
    expect(await findings()).toEqual([]);
  });

  it('time moved in Google (H-225): the appointment and its reminders follow, no notice', async () => {
    const id = await book(clinic, MONDAY_9);
    const event = clinic.google.events.get(eventIdFor(id));
    if (!event) throw new Error('no event');
    const endsAt = new Date(MONDAY_10.getTime() + HOUR_MS);
    clinic.google.events.set(event.id, { ...event, startsAt: MONDAY_10, endsAt });
    expect(await audit()).toMatchObject({ divergences: 0, repaired: 1 });
    const row = await db.withTenant(clinic.tenantId, (tx) =>
      tx.appointment.findUniqueOrThrow({ where: { id } }),
    );
    expect(row).toMatchObject({ startsAt: MONDAY_10, endsAt });
    const waiting = await db.withTenant(clinic.tenantId, (tx) =>
      tx.scheduledMessage.findMany({
        where: { appointmentId: id, state: ScheduledMessageState.scheduled },
      }),
    );
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.every((one) => one.sendAt <= MONDAY_10)).toBe(true);
    expect((await findings())[0]).toMatchObject({ detail: { action: 'followed_google' } });
    expect(deliver).not.toHaveBeenCalled();
    expect(await audit()).toMatchObject({ divergences: 0, repaired: 0 });
  });

  it.each([
    ['collides with another appointment', MONDAY_10],
    ['already passed', new Date(NOW.getTime() - 2 * HOUR_MS)],
  ])('moved in Google to a time that %s: old reminders never go out (H-236)', async (_, to) => {
    const id = await book(clinic, MONDAY_9);
    await book(clinic, MONDAY_10);
    const event = clinic.google.events.get(eventIdFor(id));
    if (!event) throw new Error('no event');
    const endsAt = new Date(to.getTime() + HOUR_MS);
    clinic.google.events.set(event.id, { ...event, startsAt: to, endsAt });
    const waiting = () =>
      db.withTenant(clinic.tenantId, (tx) =>
        tx.scheduledMessage.count({
          where: { appointmentId: id, state: ScheduledMessageState.scheduled },
        }),
      );
    expect(await waiting()).toBeGreaterThan(0);
    expect(await audit()).toMatchObject({ divergences: 1, repaired: 0 });
    expect(await codes()).toEqual(['time_moved']);
    expect(await waiting()).toBe(0);
    expect(clinic.google.events.get(event.id)).toMatchObject({ startsAt: to });
  });

  it('our cancelled appointment still in Google: reported, never deleted by the audit', async () => {
    const id = await book(clinic, MONDAY_9);
    await cancelAppointment(db, {
      tenantId: clinic.tenantId,
      contactId: clinic.contactId,
      appointmentId: id,
      now: NOW,
    });
    await audit();
    expect(await codes()).toEqual(['cancelled_still_in_google']);
    expect(clinic.google.events.has(eventIdFor(id))).toBe(true);
  });

  it('double booked: someone else busy event on top of the appointment', async () => {
    await book(clinic, MONDAY_9);
    clinic.google.externalBusy = [{ start: MONDAY_9, end: new Date(MONDAY_9.getTime() + HOUR_MS) }];
    await audit();
    expect(await codes()).toEqual(['double_booked']);
  });

  it('resolves a divergence once the two sides agree again', async () => {
    const id = await book(clinic, MONDAY_9);
    const event = clinic.google.events.get(eventIdFor(id));
    if (!event) throw new Error('no event');
    // A move into the past is never followed: it stays a divergence to report.
    clinic.google.events.set(event.id, { ...event, startsAt: PAST });
    await audit();
    clinic.google.events.set(event.id, event);
    await audit();
    expect(await active()).toEqual([]);
    expect(await findings()).toHaveLength(1);
  });
});

describe('calendar audit: the one repair', () => {
  it('puts back a missing event of ours, once, idempotently, without a notice', async () => {
    const id = await book(clinic, MONDAY_9);
    clinic.google.events.delete(eventIdFor(id));
    const inserts = clinic.google.insertCalls;
    expect(await audit()).toMatchObject({ divergences: 0, repaired: 1 });
    expect(clinic.google.events.has(eventIdFor(id))).toBe(true);
    expect(clinic.google.insertCalls).toBe(inserts + 1);
    expect(await active()).toEqual([]);
    expect((await findings())[0]).toMatchObject({
      subject: `event_missing:${id}`,
      detail: { action: 'recreated' },
    });
    expect(deliver).not.toHaveBeenCalled();
    await audit();
    expect(clinic.google.insertCalls).toBe(inserts + 1);
    expect(await findings()).toHaveLength(1);
  });

  it('restores an event the professional deleted in Google (the id stays taken)', async () => {
    const id = await book(clinic, MONDAY_9);
    await clinic.google.delete({ calendarId: 'atendimentos', eventId: eventIdFor(id) });
    expect(await audit()).toMatchObject({ repaired: 1 });
    expect(clinic.google.events.has(eventIdFor(id))).toBe(true);
  });

  it('does not repair when the time is taken: it only alerts', async () => {
    const id = await book(clinic, MONDAY_9);
    clinic.google.events.delete(eventIdFor(id));
    clinic.google.externalBusy = [{ start: MONDAY_9, end: new Date(MONDAY_9.getTime() + HOUR_MS) }];
    expect(await audit()).toMatchObject({ divergences: 2, repaired: 0 });
    expect(await codes()).toEqual(['double_booked', 'event_missing']);
    expect(clinic.google.events.has(eventIdFor(id))).toBe(false);
  });

  it('repairs only once: removed again after the repair, it is an alert', async () => {
    const id = await book(clinic, MONDAY_9);
    clinic.google.events.delete(eventIdFor(id));
    await audit();
    clinic.google.events.delete(eventIdFor(id));
    expect(await audit()).toMatchObject({ divergences: 1, repaired: 0 });
    expect(await codes()).toEqual(['event_missing']);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('never repairs a cancelled or unsynced appointment', async () => {
    const id = await book(clinic, MONDAY_9);
    await cancelAppointment(db, {
      tenantId: clinic.tenantId,
      contactId: clinic.contactId,
      appointmentId: id,
      now: NOW,
      calendar: () => link(clinic.google),
    });
    expect(await audit()).toMatchObject({ divergences: 0, repaired: 0 });
    expect(clinic.google.events.size).toBe(0);
  });
});

describe('calendar audit: safety', () => {
  it('an unreadable calendar changes nothing, not even an open finding', async () => {
    const id = await book(clinic, MONDAY_9);
    clinic.google.externalBusy = [{ start: MONDAY_9, end: new Date(MONDAY_9.getTime() + HOUR_MS) }];
    await audit();
    clinic.google.failWith = FakeFailure.down;
    expect(await audit()).toMatchObject({ skipped: 1, divergences: 0 });
    expect(await codes()).toEqual(['double_booked']);
    expect(clinic.google.events.has(eventIdFor(id))).toBe(true);
  });

  it('a tenant that disconnected Google has its open findings closed', async () => {
    await book(clinic, MONDAY_9);
    clinic.google.externalBusy = [{ start: MONDAY_9, end: new Date(MONDAY_9.getTime() + HOUR_MS) }];
    await audit();
    await audit(clinic, null);
    expect(await active()).toEqual([]);
  });

  it('keeps tenants apart: B diverging is not an A finding', async () => {
    const other = await makeClinic();
    const id = await book(other, MONDAY_9);
    other.google.events.delete(eventIdFor(id));
    other.google.externalBusy = [{ start: MONDAY_9, end: new Date(MONDAY_9.getTime() + HOUR_MS) }];
    await book(clinic, MONDAY_9);
    await audit(other);
    expect(await findings()).toEqual([]);
    expect(await codes(other)).toEqual(['double_booked', 'event_missing']);
  });

  it('stores ids, codes and times only: no name, title or content', async () => {
    await book(clinic, MONDAY_9);
    clinic.google.externalBusy = [{ start: MONDAY_9, end: new Date(MONDAY_9.getTime() + HOUR_MS) }];
    await audit();
    const [row] = await findings();
    expect(Object.keys(row?.detail as object).sort((a, b) => a.localeCompare(b))).toEqual([
      'appointmentId',
      'code',
      'startsAt',
    ]);
  });
});
