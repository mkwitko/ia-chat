import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-83: the personal booking link. Hash only, 7 days, reused while live; slots and booking
// through the shared agenda path; deposit services refused; one live booking per link.

const KEY = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
const DAY_MS = 86_400_000;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  start: '08:00',
  end: '20:00',
}));
const TTL_DAYS = 7;

let ctx: TestContext;
let owner: string;
let tenantId: string;
let contactId: string;
let serviceId: string;
let depositServiceId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { env: { META_TOKEN_KEY: KEY } });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  const ids = await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } });
    await tx.depositSettings.create({
      data: { tenantId, pixKey: 'pix@exemplo.com', receiverName: 'Clinica', city: 'Sao Paulo' },
    });
    const service = (name: string, depositCents: number | null) =>
      tx.service.create({
        data: { tenantId, name, durationMinutes: 60, priceCents: 15_000, depositCents },
      });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Pessoa Fictícia' },
    });
    return {
      contact: contact.id,
      plain: (await service('Avaliação', null)).id,
      deposit: (await service('Pacote com sinal', 5_000)).id,
    };
  });
  ({ contact: contactId, plain: serviceId, deposit: depositServiceId } = ids);
  await call('/api/availability', { rules: EVERY_DAY }, 'PUT');
});
afterAll(() => ctx.app.close());

const call = (url: string, payload?: object, method: 'POST' | 'PUT' = 'POST') =>
  ctx.app.inject({ method, url, headers: { cookie: owner }, ...(payload ? { payload } : {}) });
const pub = (path: string, payload: object) =>
  ctx.app.inject({ method: 'POST', url: `/api/booking-link/${path}`, payload });
const makeLink = async () =>
  (await call(`/api/customers/${contactId}/booking-link`)).json<{ url: string; text: string }>();
const tokenOf = (url: string) => url.split('#').pop() ?? '';

interface SlotView {
  startsAt: string;
  professionalId: string;
}
const chosen = ({ startsAt, professionalId }: SlotView) => ({ startsAt, professionalId });
const slotsOf = async (token: string, id = serviceId) =>
  (await pub('slots', { token, serviceId: id })).json<{ slots: SlotView[] }>().slots;

describe('making the link', () => {
  it('stores only the hash, lasts 7 days and reuses the live link', async () => {
    const first = await makeLink();
    expect(first.url).toMatch(/\/agendar#/);
    expect(first.text).toContain(first.url);
    const again = await makeLink();
    expect(again.url).toBe(first.url);
    const rows = await ctx.db.withTenant(tenantId, (tx) => tx.bookingLink.findMany());
    expect(rows).toHaveLength(1);
    const secret = tokenOf(first.url).split('.')[1] ?? '';
    expect(JSON.stringify(rows)).not.toContain(secret);
    const days = ((rows[0]?.expiresAt.getTime() ?? 0) - Date.now()) / DAY_MS;
    expect(Math.round(days)).toBe(TTL_DAYS);
  });

  it('refuses an unknown or malformed token', async () => {
    expect((await pub('view', { token: `${tenantId}.${'x'.repeat(32)}` })).statusCode).toBe(404);
    expect((await pub('view', { token: 'nada' })).statusCode).toBe(404);
  });

  it('closes an expired link', async () => {
    const { url } = await makeLink();
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.bookingLink.updateMany({ data: { expiresAt: new Date(Date.now() - DAY_MS) } }),
    );
    const view = (await pub('view', { token: tokenOf(url) })).json<{ state: string }>();
    expect(view.state).toBe('closed');
    expect((await pub('slots', { token: tokenOf(url), serviceId })).statusCode).toBe(410);
    // A closed link is not reused: the next request makes a new one.
    expect((await makeLink()).url).not.toBe(url);
  });
});

describe('booking through the link', () => {
  it('shows services with the deposit flag and refuses deposit services', async () => {
    const token = tokenOf((await makeLink()).url);
    const view = (await pub('view', { token })).json<{
      business: string;
      services: { id: string; deposit: boolean; priceCents: number | null }[];
    }>();
    expect(view.services.find((one) => one.id === depositServiceId)?.deposit).toBe(true);
    expect(view.services.find((one) => one.id === serviceId)?.priceCents).toBe(15_000);
    const booked = await pub('book', {
      token,
      key: randomUUID(),
      serviceId: depositServiceId,
      startsAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
    });
    expect(booked.statusCode).toBe(409);
    expect(booked.json()).toEqual({ error: 'deposit_required' });
  });

  it('books a shown slot through the shared path, once per link', async () => {
    const token = tokenOf((await makeLink()).url);
    const [slot, other] = (await slotsOf(token)).slice(-2);
    if (!slot || !other) throw new Error('no slots');
    const off = new Date(new Date(slot.startsAt).getTime() + 7 * 60_000).toISOString();
    const wrong = await pub('book', { token, key: randomUUID(), serviceId, startsAt: off });
    expect(wrong.json()).toEqual({ error: 'slot_taken' });
    const booked = await pub('book', { token, key: randomUUID(), serviceId, ...chosen(slot) });
    expect(booked.statusCode).toBe(201);
    const rows = await ctx.db.withTenant(tenantId, (tx) =>
      tx.appointment.findMany({ where: { contactId } }),
    );
    expect(rows.map((row) => row.createdBy)).toEqual(['link']);
    const view = (await pub('view', { token })).json<{ state: string; booked: object | null }>();
    expect(view).toMatchObject({ state: 'closed', booked: { serviceName: 'Avaliação' } });
    const second = await pub('book', { token, key: randomUUID(), serviceId, ...chosen(other) });
    expect(second.statusCode).toBe(410);
  });

  it('turns a slot taken meanwhile into the agenda error', async () => {
    const token = tokenOf((await makeLink()).url);
    const [slot] = await slotsOf(token);
    if (!slot) throw new Error('no slots');
    const other = await ctx.db.withTenant(tenantId, (tx) =>
      tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Outra Pessoa' } }),
    );
    const panel = await call('/api/agenda/appointments', {
      key: randomUUID(),
      serviceId,
      startsAt: slot.startsAt,
      contactId: other.id,
    });
    expect(panel.statusCode).toBe(201);
    const booked = await pub('book', { token, key: randomUUID(), serviceId, ...chosen(slot) });
    expect(booked.statusCode).toBe(409);
    expect(booked.json()).toEqual({ error: 'slot_taken' });
  });
});
