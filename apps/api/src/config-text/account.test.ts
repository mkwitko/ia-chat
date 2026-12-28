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
};

describe('apply', () => {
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
