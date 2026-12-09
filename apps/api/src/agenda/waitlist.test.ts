import { randomUUID } from 'node:crypto';
import { AgendaError, DayPeriod, WaitlistStatus } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// M-09: the agenda shows who waits on each day; the owner takes a client off the list.
// A move counts as a remarcação in Resultados, apart from new bookings and cancellations.

const DAY_MS = 86_400_000;
const AHEAD_DAYS = 10;

let ctx: TestContext;
let owner: string;
let viewer: string;
let tenantId: string;
let entryId: string;
const day = new Date(Date.now() + AHEAD_DAYS * DAY_MS).toISOString().slice(0, 10);

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  viewer = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.receptionist });
  entryId = await ctx.db.withTenant(tenantId, async (tx) => {
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Paciente Fictícia' },
    });
    const entry = await tx.slotWaitlistEntry.create({
      data: {
        tenantId,
        contactId: contact.id,
        serviceId: service.id,
        windowStart: new Date(`${day}T03:00:00Z`),
        windowEnd: new Date(new Date(`${day}T03:00:00Z`).getTime() + 2 * DAY_MS),
      },
    });
    return entry.id;
  });
});
afterAll(() => ctx.app.close());

const call = (method: 'GET' | 'DELETE', url: string, cookie = owner) =>
  ctx.app.inject({ method, url, headers: { cookie } });
const patch = (url: string, payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'PATCH', url, headers: { cookie }, payload });

describe('waitlist in the agenda', () => {
  it('shows the waiting client on the days of the window, not outside it', async () => {
    const inside = (await call('GET', `/api/agenda?from=${day}&days=1`)).json<{
      waitlist: { id: string; patientName: string; serviceName: string }[];
    }>();
    expect(inside.waitlist).toEqual([
      expect.objectContaining({
        id: entryId,
        patientName: 'Paciente Fictícia',
        serviceName: 'Sessão',
      }),
    ]);
    const before = new Date(Date.now() + 2 * DAY_MS).toISOString().slice(0, 10);
    const outside = (await call('GET', `/api/agenda?from=${before}&days=1`)).json<{
      waitlist: unknown[];
    }>();
    expect(outside.waitlist).toEqual([]);
  });

  it('H-171: the owner edits what the entry accepts; bad values and other clinics are refused', async () => {
    const url = `/api/agenda/waitlist/${entryId}`;
    const accepts = { periods: [DayPeriod.afternoon], weekdays: [2] };
    expect((await patch(url, accepts)).statusCode).toBe(200);
    const entry = await ctx.db.withTenant(tenantId, (tx) =>
      tx.slotWaitlistEntry.findUniqueOrThrow({ where: { id: entryId } }),
    );
    expect(entry).toMatchObject(accepts);
    expect((await patch(url, { periods: ['madrugada'], weekdays: [] })).statusCode).toBe(400);
    expect((await patch(url, { periods: [], weekdays: [7] })).statusCode).toBe(400);
    const stranger = await signUpVerified(ctx);
    await createTenant(ctx, stranger);
    expect((await patch(url, accepts, stranger)).statusCode).toBe(404);
  });

  it('another clinic cannot remove the entry; the owner can, with audit', async () => {
    const stranger = await signUpVerified(ctx);
    await createTenant(ctx, stranger);
    expect((await call('DELETE', `/api/agenda/waitlist/${entryId}`, stranger)).statusCode).toBe(
      404,
    );
    expect((await call('DELETE', `/api/agenda/waitlist/${entryId}`, viewer)).statusCode).toBe(200);
    expect((await call('DELETE', `/api/agenda/waitlist/${entryId}`)).statusCode).toBe(404);
    const entry = await ctx.db.withTenant(tenantId, (tx) =>
      tx.slotWaitlistEntry.findUniqueOrThrow({ where: { id: entryId } }),
    );
    expect(entry.status).toBe(WaitlistStatus.removed);
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.count({ where: { entity: 'waitlist_entry', action: 'archive' } }),
    );
    expect(audits).toBe(1);
  });
});

describe('a slot held by a waitlist offer (H-131)', () => {
  const startsAt = new Date(`${day}T12:00:00Z`); // 09:00 in Sao Paulo
  const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

  it('the agenda shows the order, what the client accepts and the held slot', async () => {
    const serviceId = await ctx.db.withTenant(tenantId, async (tx) => {
      const professional = await tx.professional.create({
        data: { tenantId, name: 'Dr. Exemplo' },
      });
      await tx.availabilityRule.createMany({
        data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          tenantId,
          professionalId: professional.id,
          weekday,
          startTime: at('09:00'),
          endTime: at('12:00'),
        })),
      });
      const service = await tx.service.findFirstOrThrow();
      const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
      const entry = await tx.slotWaitlistEntry.create({
        data: {
          tenantId,
          contactId: contact.id,
          serviceId: service.id,
          windowStart: new Date(`${day}T03:00:00Z`),
          windowEnd: new Date(new Date(`${day}T03:00:00Z`).getTime() + DAY_MS),
          periods: [DayPeriod.morning],
        },
      });
      await tx.slotOffer.create({
        data: { tenantId, entryId: entry.id, startsAt, expiresAt: new Date(Date.now() + DAY_MS) },
      });
      return service.id;
    });
    const view = (await call('GET', `/api/agenda?from=${day}&days=1`)).json<{
      waitlist: { periods: string[]; offer: { startsAt: string } | null }[];
    }>();
    expect(view.waitlist.map((item) => [item.periods, item.offer?.startsAt])).toEqual([
      [[DayPeriod.morning], startsAt.toISOString()],
    ]);
    const book = (extra: object) =>
      ctx.app.inject({
        method: 'POST',
        url: '/api/agenda/appointments',
        headers: { cookie: owner },
        payload: {
          key: randomUUID(),
          serviceId,
          startsAt: startsAt.toISOString(),
          newPatient: { name: 'Outra Paciente', phone: '11 99999-0001' },
          ...extra,
        },
      });
    const warned = await book({});
    expect(warned.statusCode).toBe(409);
    expect(warned.json()).toEqual({ error: AgendaError.slotHeld });
    expect((await book({ overrideHold: true })).statusCode).toBe(201);
  });
});
