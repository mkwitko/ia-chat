import { RECOVERY_REASONS, RecoveryReason } from '@app/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';
import { TIME_OR_PRICE } from './recovery-routes.ts';

// JOR-05 (H-130): one text per reason, approved on save, no time and no price. Fictitious data.

const PATH = '/api/growth/recovery';
const APPROVED = 'Oi! Quer que eu veja outro dia para você? (texto fictício)';

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

interface View {
  feature: { enabled: boolean };
  reasons: { reason: RecoveryReason; text: string | null; defaultText: string }[];
}

const call = (method: 'GET' | 'PUT', payload?: object, cookie = owner) =>
  ctx.app.inject({ method, url: PATH, headers: { cookie }, ...(payload ? { payload } : {}) });
const view = async () => (await call('GET')).json<View>();
const textOf = async (reason: RecoveryReason) =>
  (await view()).reasons.find((one) => one.reason === reason)?.text;

describe('recovery texts', () => {
  it('start off, every reason without an approved text but with a suggestion', async () => {
    const start = await view();
    expect(start.feature.enabled).toBe(false);
    expect(start.reasons.map((one) => one.reason)).toEqual(RECOVERY_REASONS);
    expect(start.reasons.every((one) => one.text === null && one.defaultText)).toBe(true);
  });

  it('saving approves the text of one reason; null clears it; audited', async () => {
    const reason = RecoveryReason.slotsNotChosen;
    expect((await call('PUT', { reason, text: APPROVED })).statusCode).toBe(200);
    expect(await textOf(reason)).toBe(APPROVED);
    expect(await textOf(RecoveryReason.askedPrice)).toBeNull();
    expect((await call('PUT', { reason, text: null })).statusCode).toBe(200);
    expect(await textOf(reason)).toBeNull();
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'recovery_text' } }),
    );
    expect(audits).toHaveLength(2);
  });

  it('refuses a time or a price, and an unknown reason', async () => {
    const reason = RecoveryReason.askedPrice;
    const withTime = await call('PUT', { reason, text: 'Temos às 14h amanhã' });
    expect(withTime.statusCode).toBe(400);
    expect(withTime.json()).toEqual({ error: TIME_OR_PRICE });
    expect((await call('PUT', { reason, text: 'A sessão sai R$ 150' })).statusCode).toBe(400);
    expect((await call('PUT', { reason: 'other', text: APPROVED })).statusCode).toBe(400);
    expect(await textOf(reason)).toBeNull();
  });

  it('lets the receptionist read but not change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await call('GET', undefined, receptionist)).statusCode).toBe(200);
    const reason = RecoveryReason.noShow;
    expect((await call('PUT', { reason, text: APPROVED }, receptionist)).statusCode).toBe(403);
  });
});
