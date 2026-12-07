import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb, DiscountKind } from '../index.ts';
import { currentDiscountOffers } from './offers.ts';

// H-112: only active rules over visible, active services; another tenant's rules never show.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const PRICE = 20_000;
const PERCENT = 10;

async function newTenant() {
  return db.client.tenant.create({
    data: { name: 'Descontos (fictício)', slug: `d-${randomUUID()}` },
  });
}

describe('currentDiscountOffers', () => {
  it('lists active rules over visible services and ignores the rest', async () => {
    const { id: tenantId } = await newTenant();
    const { id: otherId } = await newTenant();
    const offers = await db.withTenant(tenantId, async (tx) => {
      const seen = await tx.service.create({
        data: { tenantId, name: 'Consulta', durationMinutes: 60, priceCents: PRICE },
      });
      await tx.service.create({
        data: {
          tenantId,
          name: 'Oculto',
          durationMinutes: 30,
          priceCents: PRICE,
          visibleToPatient: false,
        },
      });
      const common = { tenantId, kind: DiscountKind.percent, value: PERCENT };
      await tx.serviceDiscount.create({
        data: { ...common, serviceId: seen.id, condition: 'à vista' },
      });
      await tx.serviceDiscount.create({ data: { ...common, serviceId: seen.id, active: false } });
      return currentDiscountOffers(tx);
    });
    await db.withTenant(otherId, (tx) =>
      tx.serviceDiscount.create({
        data: { tenantId: otherId, kind: DiscountKind.fixed, value: 500 },
      }),
    );
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({
      serviceName: 'Consulta',
      condition: 'à vista',
      finalCents: 18_000,
    });
    expect(await db.withTenant(tenantId, currentDiscountOffers)).toHaveLength(1);
  });

  it('rejects a percentage of 100 and a service of another tenant', async () => {
    const { id: tenantId } = await newTenant();
    const { id: otherId } = await newTenant();
    const foreign = await db.withTenant(otherId, (tx) =>
      tx.service.create({
        data: { tenantId: otherId, name: 'De outro', durationMinutes: 30, priceCents: PRICE },
      }),
    );
    await expect(
      db.withTenant(tenantId, (tx) =>
        tx.serviceDiscount.create({
          data: { tenantId, kind: DiscountKind.percent, value: 100 },
        }),
      ),
    ).rejects.toThrow();
    await expect(
      db.withTenant(tenantId, (tx) =>
        tx.serviceDiscount.create({
          data: { tenantId, serviceId: foreign.id, kind: DiscountKind.fixed, value: 100 },
        }),
      ),
    ).rejects.toThrow();
  });
});
