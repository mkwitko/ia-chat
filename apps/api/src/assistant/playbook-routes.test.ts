import { dbUsageStore } from '@app/ai';
import { createDb } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import { PROFILE_NOTE } from '../setup/faq-suggestion.ts';
import {
  createTenant,
  grantAi,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-77: the roteiro (saved per tenant, audited, owner only) and "Gerar perguntas" (drafts only).

const PATH = '/api/assistant/playbook';
const GENERATE = '/api/knowledge/generate';
const STEPS = [
  { text: 'Cumprimente pelo nome.', enabled: true },
  { text: 'Pergunte o que incomoda e há quanto tempo.', enabled: false },
];
const steps: Step[] = [];
let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  const store = dbUsageStore(createDb(process.env.DATABASE_URL ?? ''));
  ctx = await startTestApp(undefined, { simulatorGateway: fakeGateway(steps, store).gateway });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  await grantAi(ctx, tenantId);
});
afterAll(() => ctx.app.close());

const get = (cookie = owner) => ctx.app.inject({ method: 'GET', url: PATH, headers: { cookie } });
const put = (payload: object, cookie = owner) =>
  ctx.app.inject({ method: 'PUT', url: PATH, headers: { cookie }, payload });
const generate = (cookie = owner) =>
  ctx.app.inject({ method: 'POST', url: GENERATE, headers: { cookie }, payload: {} });

describe('roteiro de atendimento', () => {
  it('starts unsaved, so the panel offers the ready roteiro', async () => {
    expect((await get()).json()).toMatchObject({ steps: null });
  });

  it('saves the ordered steps and audits the change', async () => {
    expect((await put({ steps: STEPS })).statusCode).toBe(200);
    expect((await get()).json()).toMatchObject({ steps: STEPS });
    const audit = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'assistant_playbook' } }),
    );
    expect(audit.map((entry) => entry.after)).toEqual([{ steps: STEPS }]);
  });

  it('refuses more than 8 steps, a long step and a blank one', async () => {
    const many = Array.from({ length: 9 }, () => STEPS[0]);
    const long = [{ text: 'a'.repeat(161), enabled: true }];
    const blank = [{ text: '  ', enabled: true }];
    for (const bad of [many, long, blank]) expect((await put({ steps: bad })).statusCode).toBe(400);
  });

  it('receptionist reads but cannot change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await get(receptionist)).statusCode).toBe(200);
    expect((await put({ steps: STEPS }, receptionist)).statusCode).toBe(403);
    expect((await generate(receptionist)).statusCode).toBe(403);
  });
});

describe('gerar perguntas', () => {
  it('returns drafts, replacing an answer that states a price, and saves nothing', async () => {
    const items = [
      { question: 'Tem estacionamento?', answer: 'Sim, na rua em frente.' },
      { question: 'Quanto custa?', answer: 'A sessão custa R$ 200.' },
    ];
    steps.push({ text: JSON.stringify({ items }) });
    const response = await generate();
    expect(response.json()).toEqual({
      items: [items[0], { question: 'Quanto custa?', answer: PROFILE_NOTE }],
    });
    const saved = await ctx.db.withTenant(tenantId, (tx) => tx.knowledgeItem.count());
    expect(saved).toBe(0);
  });
});
