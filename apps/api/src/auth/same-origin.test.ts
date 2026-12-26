import { afterAll, beforeAll, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

let ctx: TestContext;
let cookie: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
});
afterAll(() => ctx.app.close());

const write = (headers: Record<string, string>) =>
  ctx.app
    .inject({ method: 'POST', url: '/api/whatsapp/retry', headers })
    .then(({ statusCode }) => statusCode);

it('refuses a write with the session that comes from another site', async () => {
  expect(await write({ cookie, origin: 'https://site.example.test' })).toBe(403);
  expect(await write({ cookie, origin: 'http://localhost:5173' })).not.toBe(403);
});

it('`actAs` in the address works only for reading', async () => {
  const status = (method: 'GET' | 'PUT') =>
    ctx.app
      .inject({ method, url: `/api/push/config?actAs=${tenantId}`, headers: { cookie } })
      .then(({ statusCode }) => statusCode);
  // Not an operator: reading as another tenant is refused; the write has no such route at all.
  expect(await status('GET')).toBe(403);
  const put = await ctx.app.inject({
    method: 'PUT',
    url: `/api/push/subscriptions?actAs=${tenantId}`,
    headers: { cookie },
    payload: {},
  });
  expect(put.statusCode).toBe(400);
});
