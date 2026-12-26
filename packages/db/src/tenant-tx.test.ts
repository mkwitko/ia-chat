import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, expect, it } from 'vitest';
import { createDb } from './index.ts';

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const SLOW_PROVIDER_MS = 5_500; // over Prisma's 5 s default
const TEST_MS = 15_000;

it(
  'keeps the transaction open while a slow provider answers',
  async () => {
    const tenant = await db.client.tenant.create({
      data: { name: 'Envio lento (fictício)', slug: `tx-${randomUUID()}` },
    });
    const work = db.withTenant(tenant.id, async (tx) => {
      await sleep(SLOW_PROVIDER_MS);
      return tx.contact.count();
    });
    await expect(work).resolves.toBe(0);
  },
  TEST_MS,
);
