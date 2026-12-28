import { randomUUID } from 'node:crypto';
import { createDb, SetupFee, TenantStatus } from '@app/db';
import { dbUsageStore, markedStore, Task } from '@app/ai';
import { Feature, SETTING_KEYS, settingOf, type SettingKey } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHAT_MESSAGES, usageTask } from '../billing/config-chat-gate.ts';
import { ErrorCode } from '../http.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import { SIMULATOR_USAGE_PREFIX } from '../simulator/simulator-routes.ts';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';
import { loadConfigState } from './state.ts';

// H-277: every change the chat offers goes in through its real route and reads back; and the chat
// answers from the account's first day until the free trial ends.

const APPLY = '/api/config-by-text/apply';
const CHAT = '/api/config-by-text/chat';
/** Nineteen changes in a row, each one re-reading the account. */
const SLOW_MS = 30_000;
const steps: Step[] = [];
let ctx: TestContext;
let cookie: string;
let tenantId: string;

beforeAll(async () => {
  // Tagged like in production (index.ts), so the limit counts the rows the chat really writes.
  const db = createDb(process.env.DATABASE_URL ?? '');
  const store = markedStore(dbUsageStore(db), SIMULATOR_USAGE_PREFIX);
  ctx = await startTestApp(undefined, { simulatorGateway: fakeGateway(steps, store).gateway });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.tenant.update({ where: { id: tenantId }, data: { plan: 'pro' } });
  });
});
afterAll(() => ctx.app.close());

const post = (url: string, payload: object) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const apply = async (...changes: object[]) => (await post(APPLY, { changes })).json<unknown>();
const state = () =>
  loadConfigState(
    {
      get: async (url) =>
        (await ctx.app.inject({ method: 'GET', url, headers: { cookie } })).json(),
      send: () => Promise.resolve(0),
    },
    new Date(),
  );

const SAMPLE: Record<SettingKey, string> = {
  professionalName: 'Dra. Fictícia',
  description: 'Atendimento de coluna.',
  phone: '(11) 99999-0000',
  website: 'https://exemplo.com.br',
  social: '@exemplo',
  otherSocial: 'facebook.com/exemplo',
  reviewLink: 'https://g.page/r/exemplo',
  paymentMethods: 'pix,cash',
  cancellationPolicy: 'Avise antes.',
  serviceFormats: 'in_person,home',
  homeArea: 'Zona sul',
  insurances: 'Nenhum',
  privateOnly: 'on',
  reimbursementReceipt: 'on',
  audience: 'Adultos',
  preparation: 'Roupa leve',
  welcomeMessage: 'Olá!',
  autonomy: 'auto',
  identityMode: 'clinic',
  assistantName: 'Bia',
  resumeAfter: '60',
  preregistration: 'full_name,heard_from',
  slotStep: '30',
  nightlySummary: '20:30',
  dailySummary: '06:30',
  reminders: '2880,120',
  returnAfterDays: '45',
  reviewDelayHours: '5',
  leadFollowUpDays: '4',
  weeklyReport: 'off',
  specialty: 'psicologia',
  anamnesis: 'on',
  anamnesisWhen: 'link_only',
  reactivationDays: '90',
  usageCap: '15000',
};

describe('apply', () => {
  beforeAll(async () => {
    const questions = [{ text: 'O que você espera?', kind: 'text', options: [], enabled: true }];
    const url = '/api/assistant/anamnesis';
    const payload = { enabled: false, trigger: 'after_first_booking', questions };
    const saved = await ctx.app.inject({ method: 'PUT', url, headers: { cookie }, payload });
    expect(saved.statusCode).toBe(200);
    expect(await apply({ kind: 'feature', feature: 'reactivation', enabled: true })).toEqual({
      applied: 1,
    });
  });

  it.each(SETTING_KEYS)('setting %s is saved and read back', async (key) => {
    const value = SAMPLE[key];
    expect(await apply({ kind: 'setting', key, value })).toEqual({ applied: 1 });
    expect(settingOf(key).current(await state())).toBe(value);
  });

  it(
    'the other changes, then what the chat takes away',
    async () => {
      const windows = [{ start: '08:00', end: '12:00' }];
      const date = '2099-01-10';
      const applied = await apply(
        { kind: 'feature', feature: 'waitlist', enabled: false },
        { kind: 'message', key: 'reminder', text: 'Oi {nome}, até {hora}!' },
        { kind: 'message', key: 'recovery_no_show', text: 'Quer marcar de novo?' },
        { kind: 'playbook_add', text: 'Não pergunte o e-mail.' },
        { kind: 'service_add', name: 'Sessão', priceCents: 20_000, durationMinutes: 45 },
        { kind: 'discount_add', serviceId: null, discount: 'percent', value: 10, condition: null },
        { kind: 'package_add', name: 'Pacote', priceCents: 80_000, sessions: 5 },
        { kind: 'place_add', name: 'Sala 2', address: 'Rua Fictícia, 20' },
        { kind: 'date_hours', date, windows },
        { kind: 'on_request', weekday: 6, date: null, enabled: true },
      );
      expect(applied).toEqual({ applied: 10 });
      const now = await state();
      expect(now.professionals[0]?.exceptions).toEqual({
        weekdays: [6],
        dates: [],
        overrides: [{ date, windows }],
      });
      expect(now.features.find((one) => one.feature === Feature.waitlist)?.enabled).toBe(false);
      const remove = (what: string, target: string | undefined) => ({
        kind: 'remove',
        what,
        target,
      });
      const [service] = now.services;
      const off = { kind: 'time_off', fromDay: date, toDay: date };
      expect(
        await apply(
          { kind: 'service_detail', serviceId: service?.id, field: 'attire', value: 'Leve' },
          off,
        ),
      ).toEqual({ applied: 2 });
      const { timeOffs, services } = await state();
      expect(services[0]).toMatchObject({ attire: 'Leve', priceCents: 20_000 });
      const removed = await apply(
        remove('time_off', timeOffs[0]?.id),
        remove('discount', now.discounts[0]?.id),
        remove('place', now.places[0]?.id),
        remove('service', service?.id),
        remove('package', 'Pacote'),
        remove('playbook_step', 'Não pergunte o e-mail.'),
        remove('date_hours', date),
      );
      expect(removed).toEqual({ applied: 7 });
      const after = await state();
      expect([after.services, after.discounts, after.playbook, after.timeOffs]).toEqual([
        [],
        [],
        [],
        [],
      ]);
    },
    SLOW_MS,
  );
});

describe('edits of what is already there (H-288)', () => {
  it(
    'each one goes in through its own route and reads back',
    async () => {
      await apply(
        { kind: 'service_add', name: 'Sessão', priceCents: 20_000, durationMinutes: 45 },
        { kind: 'service_add', name: 'Avaliação', priceCents: 30_000, durationMinutes: 60 },
        { kind: 'package_add', name: 'Pacote', priceCents: 80_000, sessions: 5 },
        { kind: 'discount_add', serviceId: null, discount: 'percent', value: 10, condition: 'pix' },
        { kind: 'place_add', name: 'Sala 2', address: 'Rua Fictícia, 20' },
        { kind: 'playbook_add', text: 'Não pergunte o e-mail.' },
        { kind: 'faq_add', question: 'Tem vaga?', answer: 'Tem.' },
      );
      const before = await state();
      const [person] = before.professionals;
      const [first, second] = before.services;
      const target = {
        package: 'Pacote',
        discount: before.discounts[0]?.id,
        place: before.places[0]?.id,
        faq: before.knowledge[0]?.id,
      };
      const kind = 'edit';
      const edit = (field: string, to: string | undefined, value: string) =>
        ({ kind, field, target: to, value }) as const;
      const changes = [
        edit('packagePrice', target.package, '90000'),
        edit('packageSessions', target.package, '6'),
        edit('packageName', target.package, 'Pacote Novo'),
        edit('discountPrice', target.discount, '2000'),
        edit('discountCondition', target.discount, ''),
        edit('discountActive', target.discount, 'off'),
        edit('placeName', target.place, 'Sala 3'),
        edit('placeAddress', target.place, 'Rua Fictícia, 30'),
        edit('placeArrival', target.place, 'Portão azul'),
        edit('playbookActive', 'Não pergunte o e-mail.', 'off'),
        edit('playbookText', 'Não pergunte o e-mail.', 'Não peça o e-mail.'),
        edit('faqQuestion', target.faq, 'Tem estacionamento?'),
        edit('professionalName', person?.id, 'Dra. Nova'),
        { kind: 'who_does', professionalId: person?.id, serviceId: second?.id, enabled: false },
        { kind: 'tone', field: 'example', value: 'Oi! Tudo certo por aqui.' },
        { kind: 'tone', field: 'signature', value: 'Dra. Nova' },
      ];
      expect(await apply(...changes)).toEqual({ applied: changes.length });
      const now = await state();
      expect(now.profile.businessProfile).toMatchObject({
        packages: [{ name: 'Pacote Novo', priceCents: 90_000, sessions: 6 }],
      });
      expect(now.discounts[0]).toMatchObject({
        kind: 'fixed',
        value: 2_000,
        condition: null,
        active: false,
      });
      expect(now.places[0]).toMatchObject({
        name: 'Sala 3',
        address: 'Rua Fictícia, 30',
        arrivalInstructions: 'Portão azul',
      });
      expect(now.playbook).toEqual([{ text: 'Não peça o e-mail.', enabled: false }]);
      expect(now.knowledge[0]).toMatchObject({ question: 'Tem estacionamento?', answer: 'Tem.' });
      expect(now.professionals[0]).toMatchObject({ name: 'Dra. Nova', serviceIds: [first?.id] });
      expect(now.tone.examples).toContain('Oi! Tudo certo por aqui.');
      expect(now.tone.answers.signatureName).toBe('Dra. Nova');
    },
    SLOW_MS,
  );
});

it('the versions Meta approves are there only on the official WhatsApp (H-288)', async () => {
  const official = async () =>
    (await state()).messages.texts.filter(({ key }) => key.startsWith('official_'));
  expect(await official()).toEqual([]);
  await ctx.db.withTenant(tenantId, (tx) =>
    tx.channel.create({
      data: {
        tenantId,
        kind: 'cloud_api',
        status: 'connected',
        wabaId: `waba-${randomUUID()}`,
        accessTokenEnc: 'ficticio',
      },
    }),
  );
  const now = await official();
  expect(now.map(({ key }) => key)).toContain('official_reminder');
  expect(now.every(({ defaultText }) => defaultText.length > 0)).toBe(true);
});

describe('the chat, the free trial (H-266) and its 200 messages (H-279)', () => {
  const ask = async () => {
    steps.push({ text: JSON.stringify({ reply: 'Oi.', changes: [], screens: [] }) });
    const response = await post(CHAT, { messages: [{ role: 'owner', text: 'oi' }] });
    steps.length = 0;
    const { error } = response.json<{ error?: string }>();
    return error ?? response.statusCode;
  };
  const setTenant = (data: {
    status?: TenantStatus;
    trialEndsAt?: Date | null;
    setupFee?: SetupFee;
    setupFeePaidAt?: Date;
  }) => ctx.db.withTenant(tenantId, (tx) => tx.tenant.update({ where: { id: tenantId }, data }));
  const use = (createdAt: Date) => {
    const row = {
      tenantId,
      task: usageTask(Task.configText),
      provider: 'openai',
      model: 'exemplo',
    };
    const data = Array.from({ length: CHAT_MESSAGES }, () => ({ ...row, createdAt }));
    return ctx.db.withTenant(tenantId, (tx) => tx.aiUsage.createMany({ data }));
  };

  it('answers while the account is set up and during the trial, not after it', async () => {
    expect(await ask()).toBe(200);
    await setTenant({ status: TenantStatus.trial, trialEndsAt: new Date() });
    expect(await ask()).toBe(200);
    await setTenant({ status: TenantStatus.restricted });
    expect(await ask()).toBe(ErrorCode.setupFeeUnpaid);
  });

  it('each message leaves a row the limit counts', async () => {
    const count = () =>
      ctx.db.withTenant(tenantId, (tx) =>
        tx.aiUsage.count({ where: { task: usageTask(Task.configText) } }),
      );
    const before = await count();
    await setTenant({ status: TenantStatus.trial });
    expect(await ask()).toBe(200);
    expect(await count()).toBe(before + 1);
  });

  it('before buying the 200 are a total, in the setup and in the trial', async () => {
    await use(new Date('2026-01-10T12:00:00Z'));
    await setTenant({ status: TenantStatus.trial });
    expect(await ask()).toBe(ErrorCode.chatTotalLimit);
    await setTenant({ status: TenantStatus.setup, trialEndsAt: null });
    expect(await ask()).toBe(ErrorCode.chatTotalLimit);
  });

  it('after buying they are a month, and start over at the purchase', async () => {
    await setTenant({ setupFee: SetupFee.paid });
    expect(await ask()).toBe(200);
    await use(new Date());
    expect(await ask()).toBe(ErrorCode.chatMonthLimit);
    await setTenant({ setupFeePaidAt: new Date() });
    expect(await ask()).toBe(200);
  });
});
