import { randomUUID } from 'node:crypto';
import { FakeCalendar } from '@app/core';
import { CalendarSyncState } from '@app/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-224: an event the professional created in Google becomes a real appointment of a patient,
// without a second event in Google. The calendar is the in-memory fake.

const DAY_MS = 86_400_000;
const MIN_DAYS_AHEAD = 3;
const EVENT_ID = 'pedro19h';
const LINK = '/api/agenda/link-event';

let ctx: TestContext;
let owner: string;
let tenantId: string;
let ids: { professionalId: string; serviceId: string; contactId: string };
const fake = new FakeCalendar();

const day = new Date(Date.now() + MIN_DAYS_AHEAD * DAY_MS).toISOString().slice(0, 10);
const startsAt = `${day}T19:00:00-03:00`;
const endsAt = `${day}T20:00:00-03:00`;
const span = { start: new Date(startsAt), end: new Date(endsAt) };

async function seed(tenant: string) {
  return ctx.db.withTenant(tenant, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.create({
      data: { tenantId: tenant, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({
      data: { tenantId: tenant, name: 'Pedro Silva', bsuid: `BR.${randomUUID()}` },
    });
    return { professionalId: professional.id, serviceId: service.id, contactId: contact.id };
  });
}

beforeAll(async () => {
  ctx = await startTestApp();
  const link = { provider: fake, calendarId: 'cal', onFailure: () => Promise.resolve() };
  ctx.app.calendar.resolve = () => Promise.resolve(() => link);
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  ids = await seed(tenantId);
  fake.externalBusy = [span];
  fake.titled = [{ ...span, id: EVENT_ID, title: 'pedro 19h', color: null }];
});
afterAll(() => ctx.app.close());

const post = (payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'POST', url: LINK, headers: { cookie }, payload });
const body = (over: object = {}) => ({ ...ids, eventId: EVENT_ID, startsAt, endsAt, ...over });
const busy = async () =>
  (
    await ctx.app.inject({
      method: 'GET',
      url: `/api/agenda/google-busy?from=${day}&days=1`,
      headers: { cookie: owner },
    })
  ).json<{ busy: { eventId: string | null; suggestion: object | null }[] }>().busy;

describe('linking a Google event to a patient (H-224)', () => {
  it('the busy block carries the event id and the patient its title names', async () => {
    expect(await busy()).toMatchObject([
      { eventId: EVENT_ID, suggestion: { contactId: ids.contactId, name: 'Pedro Silva' } },
    ]);
  });

  it('adopts the event: synced with its id, nothing inserted, the block gone', async () => {
    const reply = await post(body());
    expect(reply.statusCode).toBe(201);
    const { id } = reply.json<{ id: string }>();
    const row = await ctx.db.withTenant(tenantId, (tx) =>
      tx.appointment.findUniqueOrThrow({ where: { id } }),
    );
    expect(row).toMatchObject({ googleEventId: EVENT_ID, calendarSync: CalendarSyncState.synced });
    expect(row.startsAt).toEqual(span.start);
    expect(fake.insertCalls).toBe(0);
    expect(await busy()).toEqual([]);
    const again = await post(body());
    expect(again.json<{ id: string }>().id).toBe(id);
  });

  it('refuses an event the calendar does not have', async () => {
    expect((await post(body({ eventId: 'nao_existe' }))).statusCode).toBe(404);
  });

  it("another tenant cannot link to this tenant's patient", async () => {
    const other = await signUpVerified(ctx);
    const otherTenant = await createTenant(ctx, other);
    const theirs = await seed(otherTenant);
    fake.titled.push({ ...span, id: 'outro1', title: 'outro', color: null });
    const reply = await post(
      body({ ...theirs, contactId: ids.contactId, eventId: 'outro1' }),
      other,
    );
    expect(reply.statusCode).toBe(404);
  });

  it('cancelling deletes the adopted event by its own id', async () => {
    const remove = vi.spyOn(fake, 'delete');
    const { id } = (await post(body())).json<{ id: string }>();
    const url = `/api/agenda/appointments/${id}/cancel`;
    const reply = await ctx.app.inject({
      method: 'POST',
      url,
      headers: { cookie: owner },
      payload: {},
    });
    expect(reply.statusCode).toBe(200);
    expect(remove).toHaveBeenCalledWith({ calendarId: 'cal', eventId: EVENT_ID });
  });
});
