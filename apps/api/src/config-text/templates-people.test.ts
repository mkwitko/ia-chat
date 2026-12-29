import { randomUUID } from 'node:crypto';
import { AppointmentStatus } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-291, stage 2: the templates about people and the clinic, from the options to the real route,
// with no model configured. Fictitious data.

const BASE = '/api/config-by-text';
const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
const DAY_MS = 86_400_000;
const RULE = 'Pergunte o nome, sempre';
const DAY = new Date(Date.now() + 5 * DAY_MS).toISOString().slice(0, 10);
let ctx: TestContext;
let cookie: string;
let tenantId: string;
let ana: string;

interface Slot {
  startsAt: string;
  professionalId: string;
}
interface Options {
  services: { id: string }[];
  visits: { id: string; title: string; day: string }[];
  talks: { id: string; withYou: boolean }[];
  places: { id: string; address: string; arrival: string }[];
  playbook: { text: string; enabled: boolean }[];
  faqs: { id: string; answer: string }[];
  settings: Record<string, string>;
  tone: Record<string, string>;
  business: { name: string; cancelNoticeMinutes: number };
}

const send = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });
const options = async () => (await send('GET', `${BASE}/options`)).json<Options>();
/** Prepares the card and applies exactly what it carries, as the panel does. */
async function use(...changes: object[]) {
  const preview = await send('POST', `${BASE}/preview`, { changes });
  const card = preview.json<{ changes: { change: object; after: string }[] }>();
  const applied = await send('POST', `${BASE}/apply`, {
    changes: card.changes.map((one) => one.change),
  });
  expect(preview.json()).not.toHaveProperty('reason');
  expect(applied.json()).toEqual({ applied: changes.length });
  return card;
}
const contact = () =>
  ctx.db.withTenant(tenantId, (tx) => tx.contact.findUniqueOrThrow({ where: { id: ana } }));

beforeAll(async () => {
  ctx = await startTestApp();
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  ana = await ctx.db.withTenant(tenantId, async (tx) => {
    const { id } = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 20_000 },
    });
    await tx.professionalService.createMany({
      data: [{ tenantId, professionalId: id, serviceId: service.id }],
      skipDuplicates: true,
    });
    const phoneE164 = '+5511900001111';
    const person = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Ana Fictícia', phoneE164 },
    });
    return person.id;
  });
  const rules = ALL_WEEK.map((weekday) => ({ weekday, start: '09:00', end: '18:00' }));
  await send('PUT', '/api/availability', { rules });
});
afterAll(() => ctx.app.close());

describe('templates about people', () => {
  it('books a free time, moves it and cancels it', async () => {
    const serviceId = (await options()).services[0]?.id ?? '';
    const query = String(new URLSearchParams({ day: DAY, serviceId }));
    const { slots } = (await send('GET', `/api/agenda/slots?${query}`)).json<{ slots: Slot[] }>();
    const [first, second] = slots;
    const at = { startsAt: first?.startsAt, professionalId: first?.professionalId };
    const patient = { contactId: ana };
    const card = await use({ kind: 'visit_book', key: randomUUID(), patient, serviceId, ...at });
    expect(card.changes[0]?.after).toContain('Sessão');
    const [visit] = (await options()).visits;
    expect(visit).toMatchObject({ day: DAY });
    expect(visit?.title).toContain('Ana Fictícia');
    const appointmentId = visit?.id;
    const startsAt = second?.startsAt;
    await use({ kind: 'visit_move', key: randomUUID(), appointmentId, startsAt });
    const [moved] = (await options()).visits;
    await use({ kind: 'visit_cancel', appointmentId: moved?.id });
    expect((await options()).visits).toEqual([]);
    const live = await ctx.db.withTenant(tenantId, (tx) =>
      tx.appointment.count({ where: { status: { not: AppointmentStatus.cancelled } } }),
    );
    expect(live).toBe(0);
  });

  it('changes several fields of one file in the same card', async () => {
    const edit = (field: string, value: string) => ({
      ...{ kind: 'client_edit', contactId: ana, field, value },
    });
    await use(edit('callName', 'Aninha'), edit('period', 'morning'), edit('weekdays', '1,3'));
    await use({ kind: 'client_mark', contactId: ana, returning: true });
    expect(await contact()).toMatchObject({
      ...{ callName: 'Aninha', preferredPeriod: 'morning', preferredWeekdays: [1, 3] },
      returningClient: true,
    });
  });

  it('refuses someone who is not of this clinic', async () => {
    const change = { kind: 'client_mark', contactId: randomUUID(), returning: true };
    const refused = await send('POST', `${BASE}/preview`, { changes: [change] });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ reason: 'target_missing' });
  });
});

describe('templates about the clinic', () => {
  it('gives a rule, pauses it and takes it away', async () => {
    await use({ kind: 'playbook_add', text: RULE });
    await use({ kind: 'edit', field: 'playbookActive', target: RULE, value: 'off' });
    expect((await options()).playbook).toEqual([{ text: RULE, enabled: false }]);
    await use({ kind: 'remove', what: 'playbook_step', target: RULE });
    expect((await options()).playbook).toEqual([]);
  });

  it('registers a place and says how to get there', async () => {
    await use({ kind: 'place_add', name: 'Centro', address: 'Rua Exemplo, 10' });
    const target = (await options()).places[0]?.id;
    await use(
      { kind: 'edit', field: 'placeAddress', target, value: 'Rua Exemplo, 20' },
      { kind: 'edit', field: 'placeArrival', target, value: 'Portão azul, 2º andar' },
    );
    expect((await options()).places[0]).toMatchObject({
      ...{ address: 'Rua Exemplo, 20', arrival: 'Portão azul, 2º andar' },
    });
  });

  it('teaches an answer and changes it', async () => {
    await use({ kind: 'faq_add', question: 'Tem estacionamento?', answer: 'Sim' });
    const knowledgeId = (await options()).faqs[0]?.id;
    await use({ kind: 'faq_edit', knowledgeId, answer: 'Sim, na rua de trás' });
    expect((await options()).faqs[0]?.answer).toBe('Sim, na rua de trás');
  });

  it('saves the settings of several screens in one card', async () => {
    const setting = (key: string, value: string) => ({ kind: 'setting', key, value });
    await use(
      { kind: 'profile', field: 'name', value: 'Espaço Exemplo' },
      { kind: 'profile', field: 'cancel_notice_minutes', value: '720' },
      setting('website', 'https://exemplo.test'),
      setting('phone', '(11) 3000-0000'),
      setting('paymentMethods', 'pix,cash'),
      setting('resumeAfter', '60'),
      setting('usageCap', '15050'),
      setting('dailySummary', '06:45'),
      { kind: 'tone', field: 'length', value: 'explained' },
    );
    const { settings, business, tone } = await options();
    expect(business).toEqual({ name: 'Espaço Exemplo', cancelNoticeMinutes: 720 });
    expect(settings).toMatchObject({
      ...{ website: 'https://exemplo.test', phone: '(11) 3000-0000', paymentMethods: 'pix,cash' },
      ...{ resumeAfter: '60', usageCap: '15050', dailySummary: '06:45' },
    });
    expect(tone).toMatchObject({ length: 'explained' });
  });
});
