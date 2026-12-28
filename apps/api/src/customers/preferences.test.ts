import { randomUUID } from 'node:crypto';
import { SERVICE_DETAIL_MAX_CHARS } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-80: the four details of a service and the client's structured preferences. Fictitious data.

const SERVICE = { name: 'Ajuste', durationMinutes: 30, priceCents: 15_000, visibleToPatient: true };
const DETAILS = {
  whatToBring: 'Documento com foto',
  preparation: 'Chegue 10 minutos antes',
  attire: 'Roupa confortável',
  cancellationPolicy: 'Avise com 12 horas',
};
const PREFS = { callName: 'Zé', preferredPeriod: 'afternoon', preferredWeekdays: [5, 1, 5] };

let ctx: TestContext;
let owner: string;
let other: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  other = await signUpVerified(ctx);
  await createTenant(ctx, other);
});
afterAll(() => ctx.app.close());

type Method = 'GET' | 'POST' | 'PUT';
interface Extra {
  payload?: object;
  cookie?: string;
}
const call = (method: Method, url: string, { payload, cookie = owner }: Extra = {}) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

const newContact = () =>
  ctx.db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Cliente Fictício' },
    });
    return contact.id;
  });

describe('service details', () => {
  it('saves the four fields, keeps them on an edit without them and clears with empty text', async () => {
    const created = await call('POST', '/api/services', { payload: { ...SERVICE, ...DETAILS } });
    expect(created.statusCode).toBe(201);
    const { id } = created.json<{ id: string }>();
    expect(created.json()).toMatchObject(DETAILS);
    const kept = await call('PUT', `/api/services/${id}`, {
      payload: { ...SERVICE, priceCents: 16_000 },
    });
    expect(kept.json()).toMatchObject(DETAILS);
    const cleared = await call('PUT', `/api/services/${id}`, {
      payload: { ...SERVICE, attire: '  ' },
    });
    expect(cleared.json()).toMatchObject({ ...DETAILS, attire: null });
  });

  it('refuses a field over the limit', async () => {
    const long = 'a'.repeat(SERVICE_DETAIL_MAX_CHARS + 1);
    expect(
      (await call('POST', '/api/services', { payload: { ...SERVICE, whatToBring: long } }))
        .statusCode,
    ).toBe(400);
  });
});

describe('client preferences', () => {
  it('saves tidy preferences and shows them in the client file', async () => {
    const id = await newContact();
    expect(
      (await call('PUT', `/api/customers/${id}/preferences`, { payload: PREFS })).statusCode,
    ).toBe(200);
    const detail = (await call('GET', `/api/customers/${id}`)).json<{ preferences: object }>();
    expect(detail.preferences).toEqual({
      callName: 'Zé',
      preferredPeriod: 'afternoon',
      preferredWeekdays: [1, 5],
      returningClient: false,
    });
    // H-281: the mark is saved, and a save without it keeps it.
    const marked = { ...PREFS, returningClient: true };
    await call('PUT', `/api/customers/${id}/preferences`, { payload: marked });
    await call('PUT', `/api/customers/${id}/preferences`, { payload: PREFS });
    expect((await call('GET', `/api/customers/${id}`)).json()).toMatchObject({
      preferences: { returningClient: true },
    });
  });

  it('refuses an invalid weekday or period', async () => {
    const id = await newContact();
    const bad = [
      { ...PREFS, preferredWeekdays: [7] },
      { ...PREFS, preferredPeriod: 'madrugada' },
    ];
    for (const payload of bad)
      expect((await call('PUT', `/api/customers/${id}/preferences`, { payload })).statusCode).toBe(
        400,
      );
  });

  it("another business cannot change this business's client (RLS)", async () => {
    const id = await newContact();
    const response = await call('PUT', `/api/customers/${id}/preferences`, {
      payload: PREFS,
      cookie: other,
    });
    expect(response.statusCode).toBe(404);
    const row = await ctx.db.withTenant(tenantId, (tx) =>
      tx.contact.findUniqueOrThrow({ where: { id } }),
    );
    expect(row.callName).toBeNull();
  });
});
