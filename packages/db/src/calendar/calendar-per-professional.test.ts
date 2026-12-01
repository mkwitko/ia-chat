import { randomBytes, randomUUID } from 'node:crypto';
import { FakeCalendar, encryptToken } from '@app/core';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  bookAppointment,
  createCalendarResolver,
  createDb,
  loadScope,
  slotsIn,
  type CalendarLink,
  type Calendars,
} from '../index.ts';
import { AppointmentCreator, CalendarSyncState } from '../../generated/prisma/enums.ts';

// H-45: each professional connects their own Google Calendar. Busy time and events are those of
// the professional the appointment is for; the others are untouched.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY_9 = new Date('2027-01-04T12:00:00Z');
const MONDAY_10 = new Date('2027-01-04T13:00:00Z');
const MONDAY_11 = new Date('2027-01-04T14:00:00Z');
const HOUR_MS = 3_600_000;
const KEY = randomBytes(32).toString('base64');
const CONFIG = { clientId: 'id', clientSecret: 'secret', tokenKey: KEY };
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);
const noFailure = () => Promise.resolve();

let tenantId = '';
let ana = '';
let bruno = '';
let serviceId = '';
let contactId = '';
let brunoGoogle = new FakeCalendar();
const linkOf = (provider: FakeCalendar): CalendarLink => ({
  provider,
  calendarId: 'bruno',
  onFailure: noFailure,
});
const calendars: Calendars = (id) => (id === bruno ? linkOf(brunoGoogle) : undefined);

async function newTenant(name: string) {
  const tenant = await db.client.tenant.create({
    data: { name, slug: `gpp-${randomUUID()}`, plan: 'clinica' },
  });
  return tenant.id;
}

beforeEach(async () => {
  brunoGoogle = new FakeCalendar();
  tenantId = await newTenant('Clínica Google por profissional (fictícia)');
  ({ ana, bruno, serviceId, contactId } = await db.withTenant(tenantId, async (tx) => {
    const [first, second] = [
      await tx.professional.create({ data: { tenantId, name: 'Ana' } }),
      await tx.professional.create({ data: { tenantId, name: 'Bruno' } }),
    ];
    for (const professionalId of [first.id, second.id])
      await tx.availabilityRule.create({
        data: {
          tenantId,
          professionalId,
          weekday: 1,
          startTime: at('09:00'),
          endTime: at('12:00'),
        },
      });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    return { ana: first.id, bruno: second.id, serviceId: service.id, contactId: contact.id };
  }));
});

const slotsOf = (professionalId: string) =>
  db.withTenant(tenantId, async (tx) =>
    (
      await slotsIn(tx, {
        ...(await loadScope(tx)),
        professionalId,
        durationMinutes: 60,
        from: MONDAY_9,
        to: new Date(MONDAY_9.getTime() + 3 * HOUR_MS),
        now: NOW,
        calendar: calendars,
      })
    ).map((slot) => slot.start),
  );

const book = (professionalId: string, startsAt: Date) =>
  bookAppointment(db, {
    tenantId,
    contactId,
    serviceId,
    professionalId,
    startsAt,
    key: randomUUID(),
    createdBy: AppointmentCreator.ai,
    now: NOW,
    calendar: calendars,
  });

describe('Google Calendar per professional', () => {
  it("subtracts only the professional's own busy time", async () => {
    brunoGoogle.externalBusy = [{ start: MONDAY_10, end: MONDAY_11 }];
    expect(await slotsOf(bruno)).toEqual([MONDAY_9, MONDAY_11]);
    expect(await slotsOf(ana)).toEqual([MONDAY_9, MONDAY_10, MONDAY_11]);
  });

  it('writes the event into the calendar of the professional booked, and none for the other', async () => {
    const forBruno = await book(bruno, MONDAY_9);
    expect(forBruno).toMatchObject({ ok: true, value: { calendarSync: CalendarSyncState.synced } });
    expect(brunoGoogle.insertCalls).toBe(1);
    const forAna = await book(ana, MONDAY_10);
    expect(forAna).toMatchObject({ ok: true, value: { calendarSync: CalendarSyncState.none } });
    expect(brunoGoogle.insertCalls).toBe(1);
  });

  it('the resolver hands each professional their own calendar and none to who did not connect', async () => {
    await db.withTenant(tenantId, (tx) =>
      tx.calendarIntegration.create({
        data: {
          tenantId,
          professionalId: bruno,
          refreshTokenEnc: encryptToken('refresh', KEY),
          calendarId: 'agenda-do-bruno',
        },
      }),
    );
    const resolved = await createCalendarResolver({ db, config: CONFIG })(tenantId);
    expect(resolved?.(bruno)?.calendarId).toBe('agenda-do-bruno');
    expect(resolved?.(ana)).toBeUndefined();
  });

  it("another tenant never sees nor reuses a professional's connection (RLS)", async () => {
    await db.withTenant(tenantId, (tx) =>
      tx.calendarIntegration.create({
        data: { tenantId, professionalId: bruno, refreshTokenEnc: encryptToken('r', KEY) },
      }),
    );
    const other = await newTenant('Outra clínica (fictícia)');
    expect(await createCalendarResolver({ db, config: CONFIG })(other)).toBeNull();
    await expect(
      db.withTenant(other, (tx) =>
        tx.calendarIntegration.create({
          data: { tenantId: other, professionalId: bruno, refreshTokenEnc: 'x' },
        }),
      ),
    ).rejects.toThrow();
  });
});
