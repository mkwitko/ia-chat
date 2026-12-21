import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  signUpVerified,
  startTestApp,
  uniqueEmail,
  type TestContext,
} from '../test-support.ts';
import { Permission } from './access.ts';
import { ACT_AS_HEADER } from './operator-tenant.ts';
import { requireTenant } from './tenant-guard.ts';

// H-209: the operator opens the client's panel (owner, 21/12/2026). Only inside an active grant
// (RN-35), only settings permissions (never conversations, customers or billing changes), and
// every change is audited with the operator as actor.

const SETTINGS = '/test/act-as/settings';
const OPEN = '/test/act-as/open';
const CUSTOMERS = '/test/act-as/customers';
const operatorEmail = uniqueEmail();
const REASON = 'Ajudar a configurar os horários do consultório';
const GRANT_HOURS = 1;

let ctx: TestContext;
let owner: string;
let operator: string;
let tenantId: string;

function registerProbes(app: FastifyInstance): void {
  const ok = () => ({ ok: true });
  app.put(SETTINGS, { preHandler: requireTenant(Permission.assistantManage) }, (request) => ({
    tenantId: request.tenant?.tenantId,
    role: request.tenant?.role,
  }));
  app.get(OPEN, { preHandler: requireTenant() }, ok);
  app.get(CUSTOMERS, { preHandler: requireTenant(Permission.customersRead) }, ok);
}

beforeAll(async () => {
  ctx = await startTestApp(registerProbes, { env: { OPERATOR_EMAILS: operatorEmail } });
  owner = await signUpVerified(ctx);
  operator = await signUpVerified(ctx, operatorEmail);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const PUT = 'PUT';
const GET = 'GET';

interface Call {
  method: typeof GET | typeof PUT;
  url: string;
  cookie?: string;
  payload?: object;
}

const call = ({ method, url, cookie = operator, payload = {} }: Call) =>
  ctx.app.inject({
    method,
    url,
    ...(method === PUT ? { payload } : {}),
    headers: { cookie, [ACT_AS_HEADER]: tenantId },
  });

const grant = () =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/operator/tenants/${tenantId}/access`,
    headers: { cookie: operator },
    payload: { reason: REASON, hours: GRANT_HOURS },
  });

describe('operator acting as a client', () => {
  it('needs an active grant', async () => {
    const response = await call({ method: PUT, url: SETTINGS });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ error: 'no_active_grant' });
  });

  it('is refused to a tenant owner who is not an operator', async () => {
    expect((await call({ method: PUT, url: SETTINGS, cookie: owner })).statusCode).toBe(403);
  });

  it('opens settings inside the grant, with the operator role', async () => {
    expect((await grant()).statusCode).toBe(200);
    const response = await call({ method: PUT, url: SETTINGS });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ tenantId, role: 'operator' });
  });

  it('never opens routes without a settings permission (conversations, customers)', async () => {
    expect((await call({ method: GET, url: OPEN })).statusCode).toBe(403);
    expect((await call({ method: GET, url: CUSTOMERS })).statusCode).toBe(403);
  });

  it('audits a change with the operator as actor', async () => {
    const response = await call({
      method: PUT,
      url: '/api/features',
      payload: { features: { return_alert: true } },
    });
    expect(response.statusCode).toBe(200);
    const row = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findFirst({ where: { entity: 'features' }, orderBy: { createdAt: 'desc' } }),
    );
    expect(row?.actorType).toBe('operator');
  });
});
