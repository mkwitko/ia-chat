import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb, Plan, readOnly, withTenantReadOnly } from './index.ts';

// JOR-01 (H-125): the assistant's read tools run in a read-only transaction; a write inside one
// fails in Postgres, whatever the code tries.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 2 });
afterAll(() => db.client.$disconnect());

const READ_ONLY_ERROR = /read-only transaction/;

async function tenantWithService() {
  const tenant = await db.client.tenant.create({
    data: { name: 'Leitura (fictício)', slug: `ro-${randomUUID()}`, plan: Plan.pro },
  });
  await db.withTenant(tenant.id, (tx) =>
    tx.service.create({
      data: { tenantId: tenant.id, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    }),
  );
  return tenant.id;
}

describe('withTenantReadOnly', () => {
  it('reads the tenant rows', async () => {
    const tenantId = await tenantWithService();
    expect(await withTenantReadOnly(db, tenantId, (tx) => tx.service.count())).toBe(1);
  });

  it('refuses a write, and nothing is written', async () => {
    const tenantId = await tenantWithService();
    await expect(
      withTenantReadOnly(db, tenantId, (tx) => tx.service.updateMany({ data: { priceCents: 1 } })),
    ).rejects.toThrow(READ_ONLY_ERROR);
    const [service] = await db.withTenant(tenantId, (tx) => tx.service.findMany());
    expect(service?.priceCents).toBe(18_000);
  });

  it('readOnly(db) hands a Db whose every withTenant is read-only', async () => {
    const tenantId = await tenantWithService();
    const reader = readOnly(db);
    expect(await reader.withTenant(tenantId, (tx) => tx.service.count())).toBe(1);
    await expect(reader.withTenant(tenantId, (tx) => tx.service.deleteMany())).rejects.toThrow(
      READ_ONLY_ERROR,
    );
  });

  it('keeps RLS: another tenant reads nothing', async () => {
    const tenantId = await tenantWithService();
    const other = await tenantWithService();
    const seen = await withTenantReadOnly(db, other, (tx) =>
      tx.service.findMany({ where: { tenantId } }),
    );
    expect(seen).toEqual([]);
  });
});
