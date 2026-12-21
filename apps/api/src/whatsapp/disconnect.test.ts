import { randomBytes, randomInt } from 'node:crypto';
import { WAHA_BASE_URL } from '@app/channels/waha-fixtures';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// Owner disconnects the number in the panel: no routing, no sending, history kept, audited.

const OFFICIAL = '/api/whatsapp';
const QR = '/api/whatsapp/qr';
const DELETE = 'DELETE';
const POST = 'POST';
const digits = () => String(randomInt(1e9, 9e9));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const wahaCalls: string[] = [];
let wahaLogoutStatus = 200;
const fakeWaha: typeof fetch = (url, init) => {
  const target = url instanceof Request ? url.url : url.toString();
  if (init?.method === POST) wahaCalls.push(target);
  if (target.endsWith('/logout')) return Promise.resolve(json({}, wahaLogoutStatus));
  if (target.endsWith('/auth/qr'))
    return Promise.resolve(json({ mimetype: 'image/png', data: 'x' }));
  return Promise.resolve(json({ status: 'SCAN_QR_CODE' }, init?.method === POST ? 201 : 200));
};
const phoneNumberId = digits();
const fakeGraph: typeof fetch = (url) => {
  const target = url instanceof Request ? url.url : url.toString();
  if (target.includes('/oauth/')) return Promise.resolve(json({ access_token: 'secret-token' }));
  if (target.includes('/phone_numbers'))
    return Promise.resolve(json({ data: [{ id: phoneNumberId, display_phone_number: '+5511' }] }));
  if (target.endsWith('/message_templates'))
    return Promise.resolve(json({ id: '1', status: 'PENDING' }));
  return Promise.resolve(json({ success: true, data: [] }));
};

let ctx: TestContext;
let owner: string;
let tenantId: string;
let professional: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, {
    metaFetch: fakeGraph,
    env: {
      META_APP_ID: '1',
      META_APP_SECRET: 's',
      META_ES_CONFIG_ID: '2',
      META_TOKEN_KEY: randomBytes(32).toString('base64'),
    },
    waha: { baseUrl: WAHA_BASE_URL, apiKey: 'k', fetch: fakeWaha },
  });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  professional = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.professional });
});
afterAll(() => ctx.app.close());

const get = (cookie: string, url: string) =>
  ctx.app.inject({ method: 'GET', url, headers: { cookie } });
const del = (cookie: string, url: string) =>
  ctx.app.inject({ method: DELETE, url, headers: { cookie } });
const post = (cookie: string, url: string, payload: object = {}) =>
  ctx.app.inject({ method: POST, url, headers: { cookie }, payload });
const routeOf = (accountId: string) =>
  ctx.db.client.channelRoute.findUnique({ where: { accountId } });
const auditsOf = (id: string) =>
  ctx.db.withTenant(tenantId, (tx) => tx.auditLog.findMany({ where: { entityId: id } }));

describe('disconnect the official number', () => {
  it('has nothing to disconnect at first, and only the owner may', async () => {
    expect((await del(owner, OFFICIAL)).statusCode).toBe(404);
    expect((await del(professional, OFFICIAL)).statusCode).toBe(403);
  });

  it('drops the route and the token, keeps the channel, audits, and shows the choice again', async () => {
    const body = { code: 'c', wabaId: '777', phoneNumberId, coexistence: false };
    expect((await post(owner, `${OFFICIAL}/connect`, body)).statusCode).toBe(200);
    expect(await routeOf(phoneNumberId)).not.toBeNull();
    expect((await del(professional, OFFICIAL)).statusCode).toBe(403);
    expect(await routeOf(phoneNumberId)).not.toBeNull();

    expect((await del(owner, OFFICIAL)).statusCode).toBe(200);
    expect(await routeOf(phoneNumberId)).toBeNull();
    const channel = await ctx.db.withTenant(tenantId, (tx) =>
      tx.channel.findFirstOrThrow({ where: { phoneNumberId } }),
    );
    expect(channel).toMatchObject({ status: 'removed', accessTokenEnc: null });
    expect(await auditsOf(channel.id)).toHaveLength(1);
    expect((await get(owner, OFFICIAL)).json()).toMatchObject({ channel: null });
  });

  it('reconnecting the same number reuses the channel and the route', async () => {
    const body = { code: 'c', wabaId: '777', phoneNumberId, coexistence: false };
    expect((await post(owner, `${OFFICIAL}/connect`, body)).statusCode).toBe(200);
    expect(await routeOf(phoneNumberId)).not.toBeNull();
    expect((await get(owner, OFFICIAL)).json()).toMatchObject({
      channel: { status: 'connected' },
    });
  });

  it("does not touch another clinic's channel", async () => {
    const other = await signUpVerified(ctx);
    await createTenant(ctx, other);
    expect((await del(other, OFFICIAL)).statusCode).toBe(404);
    expect(await routeOf(phoneNumberId)).not.toBeNull();
  });
});

describe('disconnect the QR code number', () => {
  const accept = { accepted: true, version: '1.0' };
  const sessionOf = () =>
    ctx.db.withTenant(tenantId, (tx) =>
      tx.channel.findFirstOrThrow({ where: { kind: 'qr_gateway' } }),
    );

  it('is the owner only and 404 without a channel', async () => {
    expect((await del(owner, QR)).statusCode).toBe(404);
    expect((await del(professional, QR)).statusCode).toBe(403);
  });

  it('keeps everything when WAHA fails to log out', async () => {
    await post(owner, `${QR}/connect`, accept);
    const { gatewaySession } = await sessionOf();
    wahaLogoutStatus = 500;
    expect((await del(owner, QR)).statusCode).toBe(502);
    expect(await routeOf(gatewaySession ?? '')).not.toBeNull();
    expect((await sessionOf()).status).not.toBe('removed');
  });

  it('logs the session out, drops the route, and a new connect comes back to the same channel', async () => {
    const before = await sessionOf();
    wahaLogoutStatus = 200;
    wahaCalls.length = 0;
    expect((await del(owner, QR)).statusCode).toBe(200);
    expect(wahaCalls.some((url) => url.endsWith('/logout'))).toBe(true);
    expect(await routeOf(before.gatewaySession ?? '')).toBeNull();
    expect((await sessionOf()).status).toBe('removed');
    expect((await get(owner, QR)).json()).toMatchObject({ channel: null });

    expect((await post(owner, `${QR}/connect`, accept)).statusCode).toBe(200);
    const after = await sessionOf();
    expect(after).toMatchObject({ id: before.id, status: 'pending' });
    expect(await routeOf(after.gatewaySession ?? '')).not.toBeNull();
  });

  it('treats a session WAHA no longer knows as already logged out', async () => {
    wahaLogoutStatus = 404;
    expect((await del(owner, QR)).statusCode).toBe(200);
  });
});
