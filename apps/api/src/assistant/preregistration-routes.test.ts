import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-110: the owner chooses which administrative fields the assistant may ask. Audited.

const PATH = '/api/assistant/preregistration';
const ALL = ['full_name', 'birth_date', 'heard_from'];

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const get = (cookie: string) => ctx.app.inject({ method: 'GET', url: PATH, headers: { cookie } });
const put = (cookie: string, payload: object) =>
  ctx.app.inject({ method: 'PUT', url: PATH, payload, headers: { cookie } });

describe('pre-registration fields', () => {
  it('starts with the three administrative fields', async () => {
    expect((await get(owner)).json()).toEqual({ fields: ALL });
  });

  it('owner narrows them, in catalog order, and the change is audited', async () => {
    const response = await put(owner, { fields: ['heard_from', 'full_name'] });
    expect(response.json()).toEqual({ fields: ['full_name', 'heard_from'] });
    expect((await get(owner)).json()).toEqual({ fields: ['full_name', 'heard_from'] });
    const audit = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'preregistration_fields' } }),
    );
    expect(audit.map((entry) => entry.after)).toEqual([{ fields: ['full_name', 'heard_from'] }]);
  });

  it('refuses anything outside the catalog (no clinical field can be added)', async () => {
    expect((await put(owner, { fields: ['complaint'] })).statusCode).toBe(400);
    expect((await put(owner, { fields: ['full_name'], extra: 1 })).statusCode).toBe(400);
  });

  it('receptionist reads but cannot change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await get(receptionist)).statusCode).toBe(200);
    expect((await put(receptionist, { fields: ALL })).statusCode).toBe(403);
  });
});
