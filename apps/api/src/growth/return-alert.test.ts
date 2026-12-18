import { RETURN_DEFAULT_DAYS, RETURN_MAX_DAYS, RETURN_MIN_DAYS } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-104: one return interval for the business; on/off is the feature return_alert. Fictitious data.

const PATH = '/api/growth/return-alert';
const NEW_DAYS = 45;

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const call = (method: 'GET' | 'PUT', payload?: object, cookie = owner) =>
  ctx.app.inject({ method, url: PATH, headers: { cookie }, ...(payload ? { payload } : {}) });

describe('return alert settings', () => {
  it('starts with the default, saves a new interval and refuses out-of-range ones', async () => {
    expect((await call('GET')).json()).toMatchObject({ days: RETURN_DEFAULT_DAYS });
    expect((await call('PUT', { days: NEW_DAYS })).json()).toMatchObject({ days: NEW_DAYS });
    for (const days of [RETURN_MIN_DAYS - 1, RETURN_MAX_DAYS + 1]) {
      expect((await call('PUT', { days })).statusCode).toBe(400);
    }
    expect((await call('GET')).json()).toMatchObject({ days: NEW_DAYS });
  });

  it('lets the receptionist read but not change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await call('GET', undefined, receptionist)).statusCode).toBe(200);
    expect((await call('PUT', { days: NEW_DAYS }, receptionist)).statusCode).toBe(403);
  });
});
