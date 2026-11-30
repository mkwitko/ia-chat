import { REVIEW_DEFAULT_DELAY_HOURS, REVIEW_MAX_DELAY_HOURS } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// M-12: the delay and the link; on/off lives in Recursos (H-56) and is only shown. Fictitious data.

const PATH = '/api/growth/review-request';
const LINK = 'https://g.page/r/exemplo-ficticio/review';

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
const view = async () =>
  (await call('GET')).json<{
    feature: { enabled: boolean; included: boolean };
    delayHours: number;
    reviewLink: string | null;
  }>();

describe('review request settings', () => {
  it('starts off with the default delay and no link', async () => {
    expect(await view()).toMatchObject({
      feature: { enabled: false },
      delayHours: REVIEW_DEFAULT_DELAY_HOURS,
      reviewLink: null,
    });
  });

  it('no longer takes the switch here: it is in Recursos', async () => {
    expect((await call('PUT', { enabled: true, delayHours: 3 })).statusCode).toBe(400);
  });

  it('saves the delay with audit, shows the link, and refuses a delay out of range', async () => {
    await ctx.db.client.tenant.update({
      where: { id: tenantId },
      data: { businessProfile: { reviewLink: LINK } },
    });
    expect((await call('PUT', { delayHours: 5 })).statusCode).toBe(200);
    expect(await view()).toMatchObject({ delayHours: 5, reviewLink: LINK });
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'review_request' } }),
    );
    expect(audits).toHaveLength(1);
    const tooLong = { delayHours: REVIEW_MAX_DELAY_HOURS + 1 };
    expect((await call('PUT', tooLong)).statusCode).toBe(400);
  });

  it('lets the receptionist read but not change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await call('GET', undefined, receptionist)).statusCode).toBe(200);
    expect((await call('PUT', { delayHours: 3 }, receptionist)).statusCode).toBe(403);
  });
});
