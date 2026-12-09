import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-128 (JOR-04): GET /api/setup/check reads the setup under RLS and lists what is missing;
// only blockers stop the activation, and a consultório already on is never switched off.

const PATH = '/api/setup/check';
const ACTIVATE = '/api/onboarding/steps/activation';

interface Check {
  blocked: boolean;
  issues: { code: string; severity: string; text: string; fix: string }[];
}

let ctx: TestContext;

beforeAll(async () => {
  ctx = await startTestApp();
});
afterAll(() => ctx.app.close());

async function newTenant() {
  const cookie = await signUpVerified(ctx);
  const tenantId = await createTenant(ctx, cookie);
  const call = (method: 'GET' | 'PUT', url: string, payload?: object) =>
    ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });
  const check = async () => (await call('GET', PATH)).json<Check>();
  return { call, check, tenantId };
}

type Tenant = Awaited<ReturnType<typeof newTenant>>;

async function readyToActivate({ call, tenantId }: Tenant) {
  await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.channel.create({ data: { tenantId, kind: 'cloud_api', status: 'connected' } });
    await tx.service.create({
      data: { tenantId, name: 'Avaliação inicial', durationMinutes: 60, priceCents: 18_000 },
    });
  });
  await call('PUT', '/api/availability', { rules: [{ weekday: 2, start: '08:00', end: '18:00' }] });
}

const codes = (check: Check) => check.issues.map((issue) => issue.code);

describe('GET /api/setup/check', () => {
  it('lists the blockers of a new consultório', async () => {
    const check = await (await newTenant()).check();
    expect(check.blocked).toBe(true);
    expect(codes(check)).toEqual(['whatsapp_missing', 'hours_missing', 'no_visible_service']);
    expect(check.issues[0]).toMatchObject({ severity: 'blocker', fix: 'whatsapp' });
  });

  it('is clear once ready, and warns about what contradicts itself', async () => {
    const tenant = await newTenant();
    await readyToActivate(tenant);
    expect(await tenant.check()).toEqual({ blocked: false, issues: [] });
    await ctx.db.withTenant(tenant.tenantId, async (tx) => {
      await tx.service.create({
        data: {
          tenantId: tenant.tenantId,
          name: 'Retorno',
          durationMinutes: 30,
          priceCents: 0,
          preparation: 'Traga o laudo do exame',
        },
      });
      await tx.knowledgeItem.create({
        data: {
          tenantId: tenant.tenantId,
          question: 'Atende à noite?',
          answer: 'Sim, das 19h às 21h, por R$ 250,00.',
        },
      });
    });
    const check = await tenant.check();
    expect(check.blocked).toBe(false);
    expect(codes(check)).toEqual([
      'zero_price',
      'health_preparation',
      'knowledge_price',
      'knowledge_time',
    ]);
    expect(new Set(check.issues.map((issue) => issue.severity))).toEqual(new Set(['warning']));
  });

  it("reads only the caller's setup (RLS)", async () => {
    const other = await newTenant();
    await readyToActivate(other);
    const check = await (await newTenant()).check();
    expect(codes(check)).toContain('no_visible_service');
  });

  it('refuses the activation for a service nobody performs', async () => {
    const tenant = await newTenant();
    await readyToActivate(tenant);
    await ctx.db.withTenant(tenant.tenantId, async (tx) => {
      const other = await tx.service.create({
        data: { tenantId: tenant.tenantId, name: 'Sessão', durationMinutes: 30, priceCents: 9_000 },
      });
      const professional = await tx.professional.findFirstOrThrow();
      await tx.professionalService.create({
        data: { tenantId: tenant.tenantId, professionalId: professional.id, serviceId: other.id },
      });
    });
    expect(codes(await tenant.check())).toEqual(['service_without_professional']);
    const refused = await tenant.call('PUT', ACTIVATE, { status: 'done' });
    expect(refused.json()).toEqual({ error: 'service_without_professional' });
  });

  it('never switches off a consultório already on: it only shows the warning', async () => {
    const tenant = await newTenant();
    await ctx.db.client.tenant.update({
      where: { id: tenant.tenantId },
      data: { status: 'active', autonomy: 'auto' },
    });
    expect((await tenant.check()).blocked).toBe(true);
    const row = await ctx.db.client.tenant.findUniqueOrThrow({ where: { id: tenant.tenantId } });
    expect(row).toMatchObject({ status: 'active', autonomy: 'auto' });
  });
});
