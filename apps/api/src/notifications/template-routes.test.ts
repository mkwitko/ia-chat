import { randomBytes, randomUUID } from 'node:crypto';
import { encryptToken } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-214: editing the templates that go out after 24 h. Meta is a fake `fetch`; nothing leaves.

const PATH = '/api/notifications/message-templates';
const KEY = randomBytes(32).toString('base64');
const GOOD = 'Tudo certo: {servico} em {data}, até logo.';
const calls: { method: string; url: string }[] = [];

const GET = 'GET';
const TEMPLATES_EDGE = '/message_templates';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fakeMeta: typeof fetch = (url, init) => {
  calls.push({
    method: init?.method ?? 'GET',
    url: url instanceof Request ? url.url : url.toString(),
  });
  // Listing the WABA's templates (submit adopts a name already at Meta): none yet.
  if ((init?.method ?? GET) === GET && calls.at(-1)?.url.includes(TEMPLATES_EDGE))
    return Promise.resolve(json({ data: [] }));
  return Promise.resolve(json({ id: String(calls.length), status: 'PENDING', success: true }));
};

interface Message {
  kind: string;
  custom: boolean;
  currentText: string;
  attempt: { status: string; text: string } | null;
}
interface View {
  available: boolean;
  messages: Message[];
}

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, {
    metaFetch: fakeMeta,
    env: { META_APP_ID: '1', META_APP_SECRET: 's', META_ES_CONFIG_ID: '2', META_TOKEN_KEY: KEY },
  });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const call = (
  method: 'GET' | 'PUT' | 'DELETE',
  payload?: object,
  who: { cookie?: string; url?: string } = {},
) =>
  ctx.app.inject({
    method,
    url: who.url ?? PATH,
    headers: { cookie: who.cookie ?? owner },
    ...(payload ? { payload } : {}),
  });
const of = (view: View, kind: string) => view.messages.find((item) => item.kind === kind);
const connectChannel = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.channel.create({
      data: {
        tenantId,
        kind: 'cloud_api',
        status: 'connected',
        wabaId: `waba-${randomUUID()}`,
        accessTokenEnc: encryptToken('token-de-teste', KEY),
      },
    }),
  );

describe('message templates', () => {
  it('says it is not available without a connected Cloud API number', async () => {
    const view = (await call('GET')).json<View>();
    expect(view.available).toBe(false);
    expect(of(view, 'confirmation')?.custom).toBe(false);
    expect((await call('PUT', { kind: 'confirmation', text: GOOD })).statusCode).toBe(409);
    expect(calls).toHaveLength(0);
  });

  it('refuses a text Meta would reject, with the reasons', async () => {
    await connectChannel();
    const refused = await call('PUT', {
      kind: 'confirmation',
      text: '{servico} em R$ 10 www.x.com',
    });
    expect(refused.statusCode).toBe(422);
    expect(refused.json<{ problems: string[] }>().problems).toEqual(
      expect.arrayContaining(['starts_with_placeholder', 'price', 'link']),
    );
    expect((await call('PUT', { kind: 'nope', text: 'x' })).statusCode).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('submits a new version, shows it in review, refuses a second one, then cancels', async () => {
    const sent = await call('PUT', { kind: 'confirmation', text: GOOD });
    expect(sent.statusCode).toBe(200);
    const message = of(sent.json<View>(), 'confirmation');
    expect(message?.attempt).toMatchObject({ status: 'pending', text: GOOD });
    expect(message?.currentText).toContain('Agendamento confirmado');
    expect(calls.at(-1)?.url).toContain('/message_templates');
    expect((await call('PUT', { kind: 'confirmation', text: GOOD })).statusCode).toBe(409);
    const cancelled = await call('DELETE', undefined, { url: `${PATH}/confirmation` });
    expect(cancelled.statusCode).toBe(200);
    expect(of(cancelled.json<View>(), 'confirmation')?.attempt).toBeNull();
    expect(calls.at(-1)?.method).toBe('DELETE');
    expect((await call('DELETE', undefined, { url: `${PATH}/confirmation` })).statusCode).toBe(404);
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'message_templates' } }),
    );
    expect(audits).toHaveLength(2);
  });

  it('only reads for the receptionist and changes for the professional', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await call('GET', undefined, { cookie: receptionist })).statusCode).toBe(200);
    expect(
      (await call('PUT', { kind: 'reminder', text: GOOD }, { cookie: receptionist })).statusCode,
    ).toBe(403);
    expect(
      (await call('DELETE', undefined, { cookie: receptionist, url: `${PATH}/reminder` }))
        .statusCode,
    ).toBe(403);
  });
});
