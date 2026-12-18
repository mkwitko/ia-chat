import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// Spec 05, "Dias sob consulta e horários por data".

const DAY_MS = 86_400_000;
const MONDAY = 1;
const FIRST_AHEAD = 3;
const OFFSET_HOURS = -3;
const PATH = '/api/availability/exceptions';

let ctx: TestContext;
let owner: string;
let receptionist: string;
let serviceId: string;

/** The next Monday at least three days away, as a local `YYYY-MM-DD`. */
function nextMonday(): string {
  for (let ahead = FIRST_AHEAD; ; ahead += 1) {
    const local = new Date(Date.now() + ahead * DAY_MS + OFFSET_HOURS * 3_600_000);
    if (local.getUTCDay() === MONDAY) return local.toISOString().slice(0, 10);
  }
}
const MONDAY_DAY = nextMonday();

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  const tenantId = await createTenant(ctx, owner);
  receptionist = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.receptionist });
  serviceId = await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    return service.id;
  });
  await call('PUT', '/api/availability', {
    rules: [{ weekday: MONDAY, start: '09:00', end: '12:00' }],
  });
});
afterAll(() => ctx.app.close());

const call = (method: 'GET' | 'PUT', url: string, ...rest: [payload?: object, cookie?: string]) =>
  ctx.app.inject({
    method,
    url,
    headers: { cookie: rest[1] ?? owner },
    ...(rest[0] ? { payload: rest[0] } : {}),
  });
const slotsUrl = `/api/agenda/slots?day=${MONDAY_DAY}&serviceId=`;
const freeSlots = async () =>
  (await call('GET', slotsUrl + serviceId)).json<{ slots: unknown[] }>().slots.length;

describe('availability exceptions', () => {
  it('saves and reads the set; the owner changes it, the receptionist only reads', async () => {
    const body = {
      weekdays: [6],
      dates: [],
      overrides: [{ date: MONDAY_DAY, windows: [{ start: '14:00', end: '16:00' }] }],
    };
    expect((await call('PUT', PATH, body, receptionist)).statusCode).toBe(403);
    expect((await call('PUT', PATH, body)).statusCode).toBe(200);
    expect((await call('GET', PATH, undefined, receptionist)).json()).toMatchObject(body);
  });

  it('uses the hours of the date instead of the weekly ones', async () => {
    expect(await freeSlots()).toBe(2);
  });

  it('offers nothing on a date on request', async () => {
    await call('PUT', PATH, { weekdays: [], dates: [MONDAY_DAY], overrides: [] });
    expect(await freeSlots()).toBe(0);
  });

  it('offers nothing on a weekday on request, and the set can be cleared', async () => {
    await call('PUT', PATH, { weekdays: [MONDAY], dates: [], overrides: [] });
    expect(await freeSlots()).toBe(0);
    await call('PUT', PATH, { weekdays: [], dates: [], overrides: [] });
    expect(await freeSlots()).toBeGreaterThan(0);
  });

  it('refuses overlapping windows and a date both on request and with hours', async () => {
    const overlap = [
      { start: '09:00', end: '12:00' },
      { start: '11:00', end: '13:00' },
    ];
    const bad = { weekdays: [], dates: [], overrides: [{ date: MONDAY_DAY, windows: overlap }] };
    expect((await call('PUT', PATH, bad)).statusCode).toBe(400);
    const both = {
      weekdays: [],
      dates: [MONDAY_DAY],
      overrides: [{ date: MONDAY_DAY, windows: [{ start: '09:00', end: '10:00' }] }],
    };
    expect((await call('PUT', PATH, both)).statusCode).toBe(400);
  });
});
