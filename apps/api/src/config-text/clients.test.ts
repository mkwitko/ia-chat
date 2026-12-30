import { randomUUID } from 'node:crypto';
import { dbUsageStore } from '@app/ai';
import { createDb, Plan } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BLANK_CHANGE } from '../../../../packages/core/src/config-text/fixture.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-284, H-286: clients marked and their files changed from the chat. The prompt never carries the client list, and
// another account's client is neither listed nor marked. Fictitious data.

const CHAT = '/api/config-by-text/chat';
const APPLY = '/api/config-by-text/apply';
const RETURNING = '/api/customers/returning';
const REPLY = 'Confira e toque em Aplicar.';
const SILENT = 'Silenciosa Modelo';
const steps: Step[] = [];
let ctx: TestContext;
let cookie: string;
let tenantId: string;
let otherId: string;
let prompts: () => string;

const contact = (tenant: string, name: string, phoneE164: string) =>
  ctx.db.withTenant(tenant, async (tx) => {
    const data = { tenantId: tenant, bsuid: `BR.${randomUUID()}`, name, phoneE164 };
    return (await tx.contact.create({ data })).id;
  });
const marked = (tenant: string) =>
  ctx.db.withTenant(tenant, async (tx) => {
    const found = await tx.contact.findMany({ where: { returningClient: true } });
    return found
      .map(({ name }) => name)
      .toSorted((a = '', b = '') => (a ?? '').localeCompare(b ?? ''));
  });
const post = (url: string, payload: object) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const ask = (text: string, changes: object[]) => {
  steps.push({ text: JSON.stringify({ reply: REPLY, changes, screens: [] }) });
  return post(CHAT, { messages: [{ role: 'owner', text }] });
};
const say = (text: string, clients: string[]) =>
  ask(text, [{ ...BLANK_CHANGE, kind: 'client_mark', clients, enabled: true }]);
const applied = async (answer: Awaited<ReturnType<typeof ask>>) => {
  const { changes } = answer.json<{ changes: { change: object }[] }>();
  return (await post(APPLY, { changes: changes.map(({ change }) => change) })).json<object>();
};

beforeAll(async () => {
  const fake = fakeGateway(steps, dbUsageStore(createDb(process.env.DATABASE_URL ?? '')));
  prompts = () => JSON.stringify(fake);
  ctx = await startTestApp(undefined, { simulatorGateway: fake.gateway });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await grantAi(ctx, tenantId);
  const other = await createTenant(ctx, await signUpVerified(ctx));
  otherId = await contact(other, 'Alheia Fictícia', '+5511900009999');
  await contact(tenantId, 'Ana Fictícia', '+5511900001111');
  await contact(tenantId, 'João Exemplo', '+5511900002222');
  await contact(tenantId, SILENT, '+5511900003333');
});
afterAll(() => ctx.app.close());

describe('clients marked from the chat', () => {
  it('prepares one line per client, writes nothing, then applies them all', async () => {
    const answer = (
      await say('a ana, o 11 90000-2222 e a alheia já são clientes', [
        'Ana',
        '11 90000-2222',
        'Alheia',
      ])
    ).json<{
      reply: string;
      changes: { title: string; before: string; after: string; change: object }[];
    }>();
    expect(answer.changes.map(({ title }) => title)).toEqual([
      'Ana Fictícia (final 1111)',
      'João Exemplo (final 2222)',
    ]);
    expect(answer.changes[0]).toMatchObject({ before: 'sem a marca', after: 'já é cliente' });
    expect(answer.reply).toContain('Não achei na sua lista de clientes: Alheia');
    expect(await marked(tenantId)).toEqual([]);

    const changes = answer.changes.map(({ change }) => change);
    expect((await post(APPLY, { changes })).json()).toEqual({ applied: 2 });
    expect(await marked(tenantId)).toEqual(['Ana Fictícia', 'João Exemplo']);
  });

  it('with nobody found there is no card to check', async () => {
    const answer = (await say('a zuleica já é cliente', ['Zuleica'])).json<{
      reply: string;
      changes: [];
    }>();
    expect(answer.changes).toEqual([]);
    expect(answer.reply).not.toContain(REPLY);
  });

  it('fills the file: preference, tag, package bought and one session used', async () => {
    const headers = { cookie };
    const plan = { where: { id: tenantId }, data: { plan: Plan.pro } };
    await ctx.db.client.tenant.update(plan);
    const about = { ...BLANK_CHANGE, clients: ['Silenciosa'] };
    const text = 'a silenciosa prefere de manhã, etiqueta mensal, comprou o Avulso, 4 sessões, 400';
    const edit = { ...about, kind: 'client_edit' };
    const bought = { serviceName: 'Avulso', sessions: 4, priceCents: 40_000 };
    const first = await ask(text, [
      { ...edit, clientField: 'period', value: 'morning' },
      { ...edit, clientField: 'weekdays', value: '1' },
      { ...edit, clientField: 'tagAdd', value: 'mensal' },
      { ...about, kind: 'client_package', ...bought },
    ]);
    expect(await applied(first)).toEqual({ applied: 4 });
    const second = await ask('a silenciosa usou uma sessão', [
      { ...about, kind: 'client_session', enabled: true },
    ]);
    expect(await applied(second)).toEqual({ applied: 1 });

    const list = await ctx.app.inject({ method: 'GET', url: RETURNING, headers });
    const { clients } = list.json<{ clients: { name: string }[] }>();
    expect(clients.find(({ name }) => name === SILENT)).toMatchObject({
      preferredPeriod: 'morning',
      preferredWeekdays: [1],
      tags: ['mensal'],
      packages: [{ name: 'Avulso', sessions: 4, used: 1 }],
      lostReason: null,
      optedOut: false,
    });
  });

  it('the client list never goes to the model', () => {
    expect(prompts()).toContain('zuleica');
    expect(prompts()).not.toContain(SILENT);
  });

  it("another account's client is not found", async () => {
    const headers = { cookie };
    const list = await ctx.app.inject({ method: 'GET', url: RETURNING, headers });
    expect(list.body).not.toContain('Alheia');
    const payload = { contactId: otherId, returning: true };
    const answer = await ctx.app.inject({ method: 'PUT', url: RETURNING, headers, payload });
    expect(answer.statusCode).toBe(404);
  });
});
