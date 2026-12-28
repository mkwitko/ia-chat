import { dbUsageStore } from '@app/ai';
import { createDb } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import { ACT_AS_HEADER } from '../auth/operator-tenant.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  joinAs,
  signUpVerified,
  startTestApp,
  uniqueEmail,
  type TestContext,
} from '../test-support.ts';

// H-276 (was H-109), the settings chat: a turn writes nothing; "Aplicar" goes through the same
// routes as the forms (so their audit rows exist); only the owner can do either.

const CHAT = '/api/config-by-text/chat';
const GAPS = '/api/config-by-text/gaps';
const TRANSCRIBE = '/api/config-by-text/transcribe';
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
  serviceName: null,
  placeField: null,
  placeValue: null,
  enabled: null,
  toneField: null,
  toneValue: null,
};
const REPLY = 'Confira e toque em Aplicar.';

const operatorEmail = uniqueEmail();
const steps: Step[] = [];
let ctx: TestContext;
let owner: string;
let professional: string;
let tenantId: string;
let serviceId: string;

beforeAll(async () => {
  const store = dbUsageStore(createDb(process.env.DATABASE_URL ?? ''));
  ctx = await startTestApp(undefined, {
    simulatorGateway: fakeGateway(steps, store).gateway,
    env: { OPERATOR_EMAILS: operatorEmail },
  });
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
const get = (url: string, cookie = owner) =>
  ctx.app.inject({ method: 'GET', url, headers: { cookie } });
const put = (url: string, payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'PUT', url, headers: { cookie }, payload });
const owner1 = (text: string) => ({ messages: [{ role: 'owner', text }] });
const turn = (answer: { reply?: string; changes?: object[]; screens?: string[] }) => {
  const changes = (answer.changes ?? []).map((change) => ({ ...BLANK, ...change }));
  steps.push({
    text: JSON.stringify({ reply: answer.reply ?? REPLY, changes, screens: answer.screens ?? [] }),
  });
};
const say = (text: string, ...changes: object[]) => {
  turn({ changes });
  return post(CHAT, owner1(text));
};
const priceNow = () =>
  ctx.db.withTenant(
    tenantId,
    async (tx) => (await tx.service.findUniqueOrThrow({ where: { id: serviceId } })).priceCents,
  );
const audits = (entity: string) =>
  ctx.db.withTenant(tenantId, (tx) => tx.auditLog.count({ where: { entity } }));

describe('chat', () => {
  it('shows before and after and writes nothing', async () => {
    const price = { kind: 'service', serviceId, priceCents: 20_000 };
    const response = await say('aumenta a sessão para R$ 200', price);
    expect(response.json()).toEqual({
      reply: REPLY,
      changes: [
        {
          change: { kind: 'service', serviceId, priceCents: 20_000 },
          title: 'Serviço Sessão',
          before: 'R$ 180,00',
          after: 'R$ 200,00',
        },
      ],
      links: [],
    });
    expect(await priceNow()).toBe(18_000);
  });

  it('a value said earlier in the chat backs the change', async () => {
    turn({ changes: [{ kind: 'service', serviceId, priceCents: 20_000 }] });
    const messages = [
      { role: 'owner', text: 'quero 200' },
      { role: 'assistant', text: 'Em qual serviço?' },
      { role: 'owner', text: 'na sessão' },
    ];
    const response = await post(CHAT, { messages });
    expect(response.json<{ changes: unknown[] }>().changes).toHaveLength(1);
  });

  it('a number only the chat said backs nothing: it asks again and shows no card', async () => {
    turn({ changes: [{ kind: 'service', serviceId, priceCents: 20_000 }] });
    const messages = [
      { role: 'assistant', text: 'Que tal R$ 200?' },
      { role: 'owner', text: 'pode ser' },
    ];
    const body = (await post(CHAT, { messages })).json<{ reply: string; changes: unknown[] }>();
    expect(body.changes).toEqual([]);
    expect(body.reply).toContain('valor exato');
  });

  it('answers from the account, opens a screen, and drops an invented price or a "mudei"', async () => {
    turn({ reply: 'A sessão custa R$ 180,00.', screens: ['calendar'] });
    expect((await post(CHAT, owner1('quanto está a sessão?'))).json()).toEqual({
      reply: 'A sessão custa R$ 180,00.',
      changes: [],
      links: [{ label: 'Google Agenda', to: '/mais/consultorio/google-agenda' }],
    });
    for (const reply of ['A sessão custa R$ 199,00.', 'Pronto, mudei o preço.']) {
      turn({ reply });
      const body = (await post(CHAT, owner1('e agora?'))).json<{ reply: string }>();
      expect(body.reply).toContain('Ainda não mudei nada');
    }
  });

  it('only the owner: the professional gets 403', async () => {
    expect((await post(CHAT, owner1('oi'), professional)).statusCode).toBe(403);
    expect((await post(APPLY, { changes: [] }, professional)).statusCode).toBe(403);
    expect((await post(TRANSCRIBE, { audio: 'AAAA' }, professional)).statusCode).toBe(403);
    expect((await get(GAPS, professional)).statusCode).toBe(403);
  });

  it('refuses an empty message, one too long, and a chat that does not end with the owner', async () => {
    expect((await post(CHAT, owner1('  '))).statusCode).toBe(400);
    expect((await post(CHAT, owner1('x'.repeat(1001)))).statusCode).toBe(400);
    const messages = [{ role: 'assistant', text: 'oi' }];
    expect((await post(CHAT, { messages })).statusCode).toBe(400);
  });

  it('a failed transcription is a 502, never a crash', async () => {
    expect((await post(TRANSCRIBE, { audio: 'AAAA' })).statusCode).toBe(502);
  });
});

describe('gaps', () => {
  it('lists what is missing, with the question or the screen that settles it', async () => {
    const { gaps } = (await get(GAPS)).json<{ gaps: { link: { to: string }; ask?: string }[] }>();
    const to = gaps.map((gap) => gap.link.to);
    expect(to).toContain('/mais/consultorio/whatsapp');
    expect(to).toContain('/mais/consultorio/endereco');
  });

  it('the address applied leaves the list', async () => {
    const changes = [{ kind: 'place', field: 'address', value: 'Rua Fictícia, 10' }];
    expect((await post(APPLY, { changes })).json()).toEqual({ applied: 1 });
    const { gaps } = (await get(GAPS)).json<{ gaps: { link: { to: string } }[] }>();
    expect(gaps.map((gap) => gap.link.to)).not.toContain('/mais/consultorio/endereco');
  });
});

describe('the operator inside a client panel (H-209)', () => {
  it("applies to the client's account, not to the operator's own", async () => {
    const cookie = await signUpVerified(ctx, operatorEmail);
    const own = await createTenant(ctx, cookie);
    const changes = [{ kind: 'faq_add', question: 'Aceita cartão?', answer: 'Sim.' }];
    const headers = { cookie, [ACT_AS_HEADER]: tenantId };
    const response = await ctx.app.inject({
      method: 'POST',
      url: APPLY,
      payload: { changes },
      headers,
    });
    expect(response.json()).toEqual({ applied: 1 });
    const count = (id: string) =>
      ctx.db.withTenant(id, (tx) =>
        tx.knowledgeItem.count({ where: { question: 'Aceita cartão?' } }),
      );
    expect([await count(tenantId), await count(own)]).toEqual([1, 0]);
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
