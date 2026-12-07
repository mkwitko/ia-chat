import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-112: the owner registers the discounts the assistant may offer. Audited, tenant-scoped.

const PATH = '/api/discounts';
const PERCENT = 10;

let ctx: TestContext;
let owner: string;
let tenantId: string;
let serviceId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  serviceId = await ctx.db.withTenant(tenantId, async (tx) => {
    const service = await tx.service.create({
      data: { tenantId, name: 'Consulta', durationMinutes: 60, priceCents: 20_000 },
    });
    return service.id;
  });
});
afterAll(() => ctx.app.close());

interface Call {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  url: string;
  payload?: object;
}
const send = (cookie: string, call: Call) => ctx.app.inject({ ...call, headers: { cookie } });

const rule = (over: object = {}) => ({
  serviceId: null,
  kind: 'percent',
  value: PERCENT,
  condition: ' pagamento à vista ',
  active: true,
  ...over,
});

describe('discount rules', () => {
  it('creates, lists, edits and removes a rule, each step audited', async () => {
    const created = await send(owner, { method: 'POST', url: PATH, payload: rule() });
    expect(created.statusCode).toBe(201);
    const { id } = created.json<{ id: string }>();
    expect(created.json()).toMatchObject({ condition: 'pagamento à vista', serviceId: null });

    const edited = await send(owner, {
      method: 'PUT',
      url: `${PATH}/${id}`,
      payload: rule({ serviceId, kind: 'fixed', value: 1_500 }),
    });
    expect(edited.json()).toMatchObject({ serviceId, kind: 'fixed', value: 1_500 });
    expect(
      (await send(owner, { method: 'GET', url: PATH })).json<{ discounts: unknown[] }>().discounts,
    ).toHaveLength(1);

    expect((await send(owner, { method: 'DELETE', url: `${PATH}/${id}` })).statusCode).toBe(200);
    const actions = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({
        where: { entity: 'service_discount' },
        orderBy: { createdAt: 'asc' },
      }),
    );
    expect(actions.map((entry) => entry.action)).toEqual(['create', 'update', 'remove']);
  });

  it('refuses 0, 100 percent, fractions, unknown fields and a service that is not ours', async () => {
    for (const bad of [
      rule({ value: 0 }),
      rule({ value: 100 }),
      rule({ kind: 'fixed', value: 10.5 }),
      { ...rule(), extra: 1 },
    ])
      expect((await send(owner, { method: 'POST', url: PATH, payload: bad })).statusCode).toBe(400);
    const foreign = '0190a000-0000-7000-8000-000000000000';
    const other = rule({ serviceId: foreign });
    expect((await send(owner, { method: 'POST', url: PATH, payload: other })).statusCode).toBe(404);
  });

  it('receptionist reads but cannot change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await send(receptionist, { method: 'GET', url: PATH })).statusCode).toBe(200);
    const post = { method: 'POST', url: PATH, payload: rule() } as const;
    expect((await send(receptionist, post)).statusCode).toBe(403);
  });
});
