import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  uniqueEmail,
  type TestContext,
} from '../test-support.ts';
import { OperatorAction } from './grants.ts';

// H-168 (logs screen, access flow, e-mails) and H-169 (plan months).

const operatorEmail = uniqueEmail();
const REASON = 'Chamado de suporte 456: cliente sem resposta';
const MS_PER_DAY = 86_400_000;
const MONTHS = 3;

let ctx: TestContext;
let ownerCookie: string;
let operator: string;
let tenantId: string;
let ownerEmail: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { env: { OPERATOR_EMAILS: operatorEmail } });
  ownerEmail = uniqueEmail();
  ownerCookie = await signUpVerified(ctx, ownerEmail);
  operator = await signUpVerified(ctx, operatorEmail);
  tenantId = await createTenant(ctx, ownerCookie);
});
afterAll(() => ctx.app.close());

interface CallOptions {
  cookie?: string;
  payload?: object;
}
const call = (method: 'GET' | 'POST' | 'PUT', url: string, options: CallOptions = {}) =>
  ctx.app.inject({
    method,
    url,
    headers: { cookie: options.cookie ?? operator },
    ...(options.payload ? { payload: options.payload } : {}),
  });
const base = () => `/api/operator/tenants/${tenantId}`;

describe('ending a grant early', () => {
  it('shows no active grant, then the grant, then ends it and blocks the read', async () => {
    const none = await call('GET', `${base()}/access`);
    expect(none.json()).toMatchObject({ active: null, recent: [] });
    await call('POST', `${base()}/access`, { payload: { reason: REASON, hours: 4 } });
    const open = (await call('GET', `${base()}/access`)).json<{
      active: { reason: string; expiresAt: string } | null;
      recent: { operatorEmail: string; endedAt: string | null }[];
    }>();
    expect(open.active?.reason).toBe(REASON);
    expect(open.recent[0]).toMatchObject({ operatorEmail, endedAt: null });
    expect((await call('GET', `${base()}/conversations`)).statusCode).toBe(200);

    expect((await call('POST', `${base()}/access/end`)).statusCode).toBe(200);
    expect((await call('GET', `${base()}/conversations`)).statusCode).toBe(403);
    const closed = (await call('GET', `${base()}/access`)).json<{
      active: unknown;
      recent: { endedAt: string | null }[];
    }>();
    expect(closed.active).toBeNull();
    expect(closed.recent[0]?.endedAt).not.toBeNull();
  });

  it('refuses to end when there is no active grant, and refuses non-operators', async () => {
    expect((await call('POST', `${base()}/access/end`)).statusCode).toBe(409);
    expect((await call('POST', `${base()}/access/end`, { cookie: ownerCookie })).statusCode).toBe(
      403,
    );
    expect((await call('GET', `${base()}/access`, { cookie: ownerCookie })).statusCode).toBe(403);
  });

  it('is append-only: the end is a new audit row and the grant row stays', async () => {
    const rows = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ select: { action: true }, where: { actorType: 'operator' } }),
    );
    const actions = rows.map((r) => r.action);
    expect(actions).toContain(OperatorAction.accessGranted);
    expect(actions).toContain(OperatorAction.accessEnded);
  });

  it('lets a new grant open after the end', async () => {
    await call('POST', `${base()}/access`, { payload: { reason: REASON, hours: 1 } });
    expect((await call('GET', `${base()}/conversations`)).statusCode).toBe(200);
  });
});

describe('account e-mails (operator only)', () => {
  it('lists the owner and the other members to the operator', async () => {
    const member = await joinAs(ctx, { ownerCookie, tenantId, role: Role.receptionist });
    expect(member).toBeTruthy();
    const rows = (await call('GET', `/api/operator/clients?tenantId=${tenantId}`)).json<
      { ownerEmail: string | null; members: { email: string; role: string }[] }[]
    >();
    expect(rows[0]?.ownerEmail).toBe(ownerEmail);
    expect(rows[0]?.members).toHaveLength(2);
    expect(rows[0]?.members[0]).toEqual({ email: ownerEmail, role: Role.owner });
  });

  it('never reaches a tenant user', async () => {
    const response = await call('GET', `/api/operator/clients?tenantId=${tenantId}`, {
      cookie: ownerCookie,
    });
    expect(response.statusCode).toBe(403);
    expect(response.body).not.toContain(ownerEmail);
  });
});

describe('plan months (H-169)', () => {
  const release = (payload: object, cookie = operator) =>
    call('PUT', `${base()}/courtesy`, { cookie, payload });

  it('requires the duration and bounds it', async () => {
    expect((await release({ plan: 'pro', setupFee: 'waived' })).statusCode).toBe(400);
    expect((await release({ plan: 'pro', setupFee: 'waived', months: 0 })).statusCode).toBe(400);
    expect((await release({ plan: 'pro', setupFee: 'waived', months: 37 })).statusCode).toBe(400);
    expect(
      (await release({ plan: 'pro', setupFee: 'waived', months: MONTHS }, ownerCookie)).statusCode,
    ).toBe(403);
  });

  it('stores the end date, audits it and shows it in the clients list', async () => {
    const before = Date.now();
    const response = await release({ plan: 'pro', setupFee: 'waived', months: MONTHS });
    expect(response.statusCode).toBe(200);
    const { planEndsAt } = response.json<{ planEndsAt: string }>();
    const ends = new Date(planEndsAt).getTime();
    expect(ends).toBeGreaterThan(before + 27 * MS_PER_DAY * MONTHS);
    expect(ends).toBeLessThan(before + 32 * MS_PER_DAY * MONTHS);
    const rows = (await call('GET', `/api/operator/clients?tenantId=${tenantId}`)).json<
      { planEndsAt: string | null }[]
    >();
    expect(rows[0]?.planEndsAt).toBe(planEndsAt);
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { action: OperatorAction.courtesy } }),
    );
    expect(audits[0]?.after).toMatchObject({ months: MONTHS, endsAt: planEndsAt });
  });
});

describe('operator logs', () => {
  const logs = async (query: string) =>
    (await call('GET', `/api/operator/logs?${query}`)).json<{
      items: { type: string; tenantId: string | null; actorEmail: string | null }[];
      page: number;
      hasMore: boolean;
    }>();

  it('lists operator actions of a client, newest first, with the operator e-mail', async () => {
    const result = await logs(`tenantId=${tenantId}`);
    expect(result.items.length).toBeGreaterThanOrEqual(4);
    expect(result.items.every((i) => i.tenantId === tenantId)).toBe(true);
    expect(result.items[0]?.actorEmail).toBe(operatorEmail);
  });

  it('filters by type and by period', async () => {
    const byType = await logs(`tenantId=${tenantId}&type=${OperatorAction.courtesy}`);
    expect(byType.items.map((i) => i.type)).toEqual([OperatorAction.courtesy]);
    const future = new Date(Date.now() + MS_PER_DAY).toISOString();
    const empty = await logs(`tenantId=${tenantId}&from=${encodeURIComponent(future)}`);
    expect(empty.items).toEqual([]);
  });

  it('includes platform events and filters them by event name', async () => {
    await ctx.db.client.opsEvent.create({
      data: { event: 'webhook_error', tenantId, code: 'bad_signature' },
    });
    const all = await logs(`tenantId=${tenantId}`);
    expect(all.items.map((i) => i.type)).toContain('webhook_error');
    const only = await logs(`tenantId=${tenantId}&type=webhook_error`);
    expect(only.items.map((i) => i.type)).toEqual(['webhook_error']);
  });

  it('paginates and refuses non-operators and bad filters', async () => {
    const second = await logs(`tenantId=${tenantId}&page=2`);
    expect(second.page).toBe(2);
    expect(second.items).toEqual([]);
    expect((await call('GET', '/api/operator/logs', { cookie: ownerCookie })).statusCode).toBe(403);
    expect((await call('GET', '/api/operator/logs?page=0')).statusCode).toBe(400);
    expect((await call('GET', `/api/operator/logs?tenantId=${randomUUID()}`)).statusCode).toBe(200);
  });
});
