import { randomUUID } from 'node:crypto';
import { dbUsageStore } from '@app/ai';
import { createDb } from '@app/db';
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

// H-284: several clients marked from the chat. The prompt never carries the client list, and
// another account's client is neither listed nor marked. Fictitious data.

const CHAT = '/api/config-by-text/chat';
const APPLY = '/api/config-by-text/apply';
const RETURNING = '/api/customers/returning';
const REPLY = 'Confira e toque em Aplicar.';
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
const say = (text: string, clients: string[]) => {
  const change = { ...BLANK_CHANGE, kind: 'client_mark', clients, enabled: true };
  steps.push({ text: JSON.stringify({ reply: REPLY, changes: [change], screens: [] }) });
  return post(CHAT, { messages: [{ role: 'owner', text }] });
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
  await contact(tenantId, 'Silenciosa Modelo', '+5511900003333');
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

  it('the client list never goes to the model', () => {
    expect(prompts()).toContain('zuleica');
    expect(prompts()).not.toContain('Silenciosa');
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
