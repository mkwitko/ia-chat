import { FakeCalendar } from '@app/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';
import { GOOGLE_SYNC_PATH } from './google-sync-route.ts';

// H-237: the agenda's "Atualizar" runs the calendar audit of the caller's own tenant.

const auditNow = vi.fn();
let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { auditCalendarNow: auditNow });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const link = { provider: new FakeCalendar(), calendarId: 'c', onFailure: () => Promise.resolve() };
beforeEach(() => {
  auditNow.mockReset();
  ctx.app.calendar.resolve = () => Promise.resolve(() => link);
});
const sync = (headers: Record<string, string> = { cookie: owner }) =>
  ctx.app.inject({ method: 'POST', url: GOOGLE_SYNC_PATH, headers });

describe('POST /api/agenda/google-sync', () => {
  it('audits only the caller tenant and says what changed', async () => {
    auditNow.mockResolvedValue({ divergences: 1, repaired: 2, skipped: 0 });
    const reply = await sync();
    expect(reply.json()).toEqual({ status: 'done', updated: 2, open: 1 });
    expect(auditNow.mock.calls).toEqual([[tenantId]]);
  });

  it('answers pending when the audit is still running', async () => {
    auditNow.mockResolvedValue(null);
    expect((await sync()).json()).toEqual({ status: 'pending' });
  });

  it('says it failed when Google could not be read', async () => {
    auditNow.mockResolvedValue({ divergences: 0, repaired: 0, skipped: 1 });
    expect((await sync()).statusCode).toBe(502);
  });

  it('has nothing to do without a connected Google calendar', async () => {
    ctx.app.calendar.resolve = () => Promise.resolve(null);
    expect((await sync()).json()).toEqual({ status: 'off' });
    expect(auditNow).not.toHaveBeenCalled();
  });

  it('refuses a caller with no session', async () => {
    expect((await sync({})).statusCode).toBe(401);
    expect(auditNow).not.toHaveBeenCalled();
  });
});
