import { randomUUID } from 'node:crypto';
import { CRM_MAX_TAGS, CRM_NOTES_MAX_LENGTH, CRM_TAG_MAX_LENGTH } from '@app/core';
import { Plan } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-58: tags and the private note of a client, behind Feature.crm. Fictitious clients.

const NOTE = 'Prefere horário depois das 18h; cunhada indicou.';

let ctx: TestContext;
let owner: string;
let tenantId: string;
let basic: string;
let basicTenantId: string;

const newContact = (id: string) =>
  ctx.db.withTenant(id, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId: id, bsuid: `BR.${randomUUID()}`, name: 'Cliente Fictício' },
    });
    return contact.id;
  });

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  basic = await signUpVerified(ctx);
  basicTenantId = await createTenant(ctx, basic);
  await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { plan: Plan.pro } });
});
afterAll(() => ctx.app.close());

interface Extra {
  payload?: object;
  cookie?: string;
}
const call = (method: 'GET' | 'PATCH', url: string, extra: Extra = {}) =>
  ctx.app.inject({
    method,
    url,
    headers: { cookie: extra.cookie ?? owner },
    ...(extra.payload ? { payload: extra.payload } : {}),
  });
const patch = (id: string, payload: object, cookie = owner) =>
  call('PATCH', `/api/customers/${id}/crm`, { payload, cookie });

interface Detail {
  tags: string[];
  notes: string | null;
  stage: string;
}
const detail = async (id: string, cookie = owner) =>
  (await call('GET', `/api/customers/${id}`, { cookie })).json<Detail>();
const listed = async (query: string) =>
  (await call('GET', `/api/customers?${query}`)).json<{ id: string; tags: string[] }[]>();

describe('client tags and note', () => {
  it('saves tidy tags and the note, shows them on the client and never in the list note', async () => {
    const id = await newContact(tenantId);
    const saved = await patch(id, { tags: ['VIP', ' vip ', 'convênio  X'], notes: NOTE });
    expect(saved.statusCode).toBe(200);
    expect(await detail(id)).toMatchObject({ tags: ['VIP', 'convênio X'], notes: NOTE });
    const row = (await listed('')).find((item) => item.id === id);
    expect(row?.tags).toEqual(['VIP', 'convênio X']);
    expect(JSON.stringify(row)).not.toContain('cunhada');
    await patch(id, { notes: '' });
    expect((await detail(id)).notes).toBeNull();
  });

  it('filters the list by tag without case and offers the tags in use', async () => {
    const tagged = await newContact(tenantId);
    const other = await newContact(tenantId);
    await patch(tagged, { tags: ['Retorno mensal'] });
    await patch(other, { tags: ['vip'] });
    const ids = (await listed('tag=retorno%20MENSAL')).map((item) => item.id);
    expect(ids).toEqual([tagged]);
    const tags = (await call('GET', '/api/customers/tags')).json<string[]>();
    expect(tags).toEqual(expect.arrayContaining(['Retorno mensal']));
    expect(new Set(tags.map((tag) => tag.toLowerCase())).size).toBe(tags.length);
  });

  it('keeps the note and the tags out of the audit trail text', async () => {
    const id = await newContact(tenantId);
    await patch(id, { notes: NOTE });
    const rows = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'contact', entityId: id } }),
    );
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain('cunhada');
  });

  it('refuses what is too long or too many', async () => {
    const id = await newContact(tenantId);
    const tooMany = Array.from({ length: CRM_MAX_TAGS + 1 }, (_, i) => `t${String(i)}`);
    expect((await patch(id, { tags: tooMany })).statusCode).toBe(400);
    expect((await patch(id, { tags: ['x'.repeat(CRM_TAG_MAX_LENGTH + 1)] })).statusCode).toBe(400);
    expect((await patch(id, { notes: 'x'.repeat(CRM_NOTES_MAX_LENGTH + 1) })).statusCode).toBe(400);
    expect((await patch(id, { name: 'outro' })).statusCode).toBe(400);
  });

  it('does not touch another tenant', async () => {
    const mine = await newContact(tenantId);
    const theirs = await newContact(basicTenantId);
    expect((await patch(theirs, { tags: ['x'] })).statusCode).toBe(404);
    expect((await detail(mine, basic)).tags).toBeUndefined();
  });
});

describe('without the CRM feature (outside the plan, or turned off)', () => {
  it('answers 403 and shows no tags or note', async () => {
    const id = await newContact(basicTenantId);
    expect((await patch(id, { tags: ['x'] }, basic)).statusCode).toBe(403);
    expect((await call('GET', '/api/customers/tags', { cookie: basic })).statusCode).toBe(403);
    expect((await call('GET', '/api/customers?tag=x', { cookie: basic })).statusCode).toBe(403);
    const view = await detail(id, basic);
    expect(view).toMatchObject({ tags: [], notes: null });
  });

  it('hides what was saved while the owner has it off, and brings it back on', async () => {
    const id = await newContact(tenantId);
    await patch(id, { tags: ['vip'], notes: NOTE });
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.featureSetting.create({ data: { tenantId, feature: 'crm', enabled: false } }),
    );
    expect(await detail(id)).toMatchObject({ tags: [], notes: null });
    expect((await patch(id, { tags: ['x'] })).statusCode).toBe(403);
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.featureSetting.deleteMany({ where: { tenantId, feature: 'crm' } }),
    );
    expect(await detail(id)).toMatchObject({ tags: ['vip'], notes: NOTE });
  });
});
