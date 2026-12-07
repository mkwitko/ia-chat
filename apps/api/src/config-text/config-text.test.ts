import { dbUsageStore } from '@app/ai';
import { createDb } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-109 "Configurar falando": a proposal writes nothing; "Aplicar" goes through the same routes
// as the forms (so their audit rows exist); only the owner can do either; doubt is "não entendi".

const PROPOSE = '/api/config-by-text/propose';
const APPLY = '/api/config-by-text/apply';
const FRIDAY = 5;
const SATURDAY = 6;
const DAYS_AHEAD = 20;
const BLANK = {
  weekday: null,
  windows: null,
  serviceId: null,
  priceCents: null,
  durationMinutes: null,
  fromDay: null,
  toDay: null,
  fromTime: null,
  toTime: null,
  reason: null,
  knowledgeId: null,
  question: null,
  answer: null,
  profileField: null,
  profileValue: null,
};

const steps: Step[] = [];
let ctx: TestContext;
let owner: string;
let professional: string;
let tenantId: string;
let serviceId: string;

beforeAll(async () => {
  const store = dbUsageStore(createDb(process.env.DATABASE_URL ?? ''));
  ctx = await startTestApp(undefined, { simulatorGateway: fakeGateway(steps, store).gateway });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  await grantAi(ctx, tenantId);
  professional = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.professional });
  serviceId = await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 45, priceCents: 18_000 },
    });
    return service.id;
  });
  await put('/api/availability', { rules: [{ weekday: FRIDAY, start: '08:00', end: '17:00' }] });
});
afterAll(() => ctx.app.close());

const post = (url: string, payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const put = (url: string, payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'PUT', url, headers: { cookie }, payload });
const say = (text: string, ...changes: object[]) => {
  steps.push({
    text: JSON.stringify({ changes: changes.map((c) => ({ ...BLANK, ...c })), unsupported: false }),
  });
  return post(PROPOSE, { text });
};
const priceNow = () =>
  ctx.db.withTenant(
    tenantId,
    async (tx) => (await tx.service.findUniqueOrThrow({ where: { id: serviceId } })).priceCents,
  );
const audits = (entity: string) =>
  ctx.db.withTenant(tenantId, (tx) => tx.auditLog.count({ where: { entity } }));

describe('propose', () => {
  it('shows before and after and writes nothing', async () => {
    const price = { kind: 'service', serviceId, priceCents: 20_000 };
    const response = await say('aumenta a sessão para R$ 200', price);
    expect(response.json()).toEqual({
      changes: [
        {
          change: { kind: 'service', serviceId, priceCents: 20_000 },
          title: 'Serviço Sessão',
          before: 'R$ 180,00',
          after: 'R$ 200,00',
        },
      ],
    });
    expect(await priceNow()).toBe(18_000);
  });

  it('"não entendi", with the screens, when a number is not in the sentence', async () => {
    const price = { kind: 'service', serviceId, priceCents: 20_000 };
    const body = (await say('aumenta a sessão um pouco', price)).json<{
      unsupported: { message: string; links: { to: string }[] };
    }>();
    expect(body.unsupported.message).toContain('Não entendi');
    expect(body.unsupported.links.map((link) => link.to)).toContain('/mais/consultorio/servicos');
    expect(await priceNow()).toBe(18_000);
  });

  it('only the owner: the professional gets 403', async () => {
    expect((await post(PROPOSE, { text: 'oi' }, professional)).statusCode).toBe(403);
    expect((await post(APPLY, { changes: [] }, professional)).statusCode).toBe(403);
  });

  it('refuses an empty or too long sentence', async () => {
    expect((await post(PROPOSE, { text: '  ' })).statusCode).toBe(400);
    expect((await post(PROPOSE, { text: 'x'.repeat(501) })).statusCode).toBe(400);
  });
});

describe('apply', () => {
  it('runs the form route (its audit row exists) and its own audit row, without the sentence', async () => {
    const before = { service: await audits('service'), mine: await audits('config_by_text') };
    const response = await post(APPLY, {
      changes: [{ kind: 'service', serviceId, priceCents: 20_000 }],
    });
    expect(response.json()).toEqual({ applied: 1 });
    expect(await priceNow()).toBe(20_000);
    expect(await audits('service')).toBe(before.service + 1);
    expect(await audits('config_by_text')).toBe(before.mine + 1);
  });

  it('two changes to the week keep both (state is re-read between them)', async () => {
    const changes = [FRIDAY, SATURDAY].map((weekday) => ({
      kind: 'availability',
      weekday,
      windows: [{ start: '09:00', end: '18:00' }],
    }));
    expect((await post(APPLY, { changes })).json()).toEqual({ applied: 2 });
    const view = await ctx.app.inject({
      method: 'GET',
      url: '/api/availability',
      headers: { cookie: owner },
    });
    expect(view.json<{ rules: { weekday: number; end: string }[] }>().rules).toEqual([
      expect.objectContaining({ weekday: FRIDAY, end: '18:00' }),
      expect.objectContaining({ weekday: SATURDAY, end: '18:00' }),
    ]);
  });

  it('a day off goes through the time-off route', async () => {
    const day = new Date(Date.now() + DAYS_AHEAD * 86_400_000).toISOString().slice(0, 10);
    const response = await post(APPLY, {
      changes: [{ kind: 'time_off', fromDay: day, toDay: day }],
    });
    expect(response.json()).toEqual({ applied: 1 });
    const list = await ctx.app.inject({
      method: 'GET',
      url: '/api/time-offs',
      headers: { cookie: owner },
    });
    expect(list.json<{ timeOffs: unknown[] }>().timeOffs).toHaveLength(1);
  });

  it('stops at a target that is gone and says how many went in', async () => {
    const gone = '33333333-3333-4333-8333-333333333333';
    const response = await post(APPLY, {
      changes: [
        { kind: 'faq_add', question: 'Tem estacionamento?', answer: 'Sim.' },
        { kind: 'service', serviceId: gone, priceCents: 1 },
      ],
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({ applied: 1, error: 'target_missing' });
  });

  it('refuses a kind that does not exist', async () => {
    const response = await post(APPLY, { changes: [{ kind: 'delete_everything' }] });
    expect(response.statusCode).toBe(400);
  });
});
