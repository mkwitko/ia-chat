import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { roles, Permission, Role } from '../auth/access.ts';
import { HttpStatus } from '../http.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// M-05 (H-61): customers and results by role. The receptionist reads and updates customers,
// never exports, and does not read results.

const NO_CONTENT = 204;

let ctx: TestContext;
let owner: string;
let professional: string;
let receptionist: string;
let contactId: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  professional = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.professional });
  receptionist = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.receptionist });
  contactId = await ctx.db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Cliente Papel' },
    });
    return contact.id;
  });
});
afterAll(() => ctx.app.close());

interface Call {
  method: 'GET' | 'PATCH' | 'DELETE';
  url: string;
  cookie: string;
  payload?: object;
}
const status = async ({ method, url, cookie, payload }: Call) =>
  (await ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) }))
    .statusCode;

describe('permission table', () => {
  const can = (role: Role, request: Parameters<(typeof roles)[Role]['authorize']>[0]) =>
    roles[role].authorize(request).success;

  it('gives the receptionist customers read and update, but no export and no results', () => {
    expect(can(Role.receptionist, Permission.customersRead)).toBe(true);
    expect(can(Role.receptionist, Permission.customersUpdate)).toBe(true);
    expect(can(Role.receptionist, Permission.customersExport)).toBe(false);
    expect(can(Role.receptionist, Permission.resultsRead)).toBe(false);
  });

  it.each([Role.owner, Role.professional])('gives %s everything', (role) => {
    expect(can(role, Permission.customersExport)).toBe(true);
    expect(can(role, Permission.resultsRead)).toBe(true);
  });
});

describe('customers and results routes by role', () => {
  it('lets every role read customers', async () => {
    for (const cookie of [owner, professional, receptionist]) {
      expect(await status({ method: 'GET', url: '/api/customers', cookie: cookie })).toBe(
        HttpStatus.ok,
      );
    }
  });

  it('lets the receptionist update a customer', async () => {
    const url = `/api/customers/${contactId}`;
    expect(
      await status({
        method: 'PATCH',
        url: url,
        cookie: receptionist,
        payload: { name: 'Cliente Novo' },
      }),
    ).toBe(HttpStatus.ok);
  });

  it('keeps erasing a history and reading a CPF from the receptionist (H-252)', async () => {
    const readings = `/api/customers/${contactId}/readings`;
    const messages = `/api/customers/${contactId}/messages`;
    const as = (cookie: string) =>
      Promise.all([
        status({ method: 'GET', url: readings, cookie }),
        status({ method: 'DELETE', url: messages, cookie }),
      ]);
    expect(await as(receptionist)).toEqual([HttpStatus.forbidden, HttpStatus.forbidden]);
    expect(await as(professional)).toEqual([HttpStatus.ok, NO_CONTENT]);
  });

  it('audits which fields changed, never their values', async () => {
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entityId: contactId } }),
    );
    expect(JSON.stringify(audits)).toContain('"changed":["name"]');
    expect(JSON.stringify(audits)).not.toContain('Cliente');
  });

  it('shows results to the owner and the professional, not to the receptionist', async () => {
    expect(await status({ method: 'GET', url: '/api/results', cookie: owner })).toBe(HttpStatus.ok);
    expect(await status({ method: 'GET', url: '/api/results', cookie: professional })).toBe(
      HttpStatus.ok,
    );
    expect(await status({ method: 'GET', url: '/api/results', cookie: receptionist })).toBe(
      HttpStatus.forbidden,
    );
  });
});
