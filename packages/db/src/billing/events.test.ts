import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createDb, EventOutcome, handleBillingEvent } from '../index.ts';

// H-111: only one delivery applies an event, even when several arrive at once. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const PARALLEL_DELIVERIES = 5;
const SUBSCRIPTION_DELETED = 'SUBSCRIPTION_DELETED';

const eventOf = (id: string) => ({
  id,
  event: SUBSCRIPTION_DELETED,
  subscription: { id: `sub-${randomUUID()}` },
});

async function race(id: string) {
  const outcomes = await Promise.all(
    Array.from({ length: PARALLEL_DELIVERIES }, () => handleBillingEvent(db, eventOf(id))),
  );
  return outcomes.filter((outcome) => outcome === EventOutcome.applied);
}

describe('handleBillingEvent', () => {
  it('applies a stored-but-unapplied event once when deliveries race', async () => {
    const id = `evt-${randomUUID()}`;
    await db.client.billingEvent.create({ data: { id, type: SUBSCRIPTION_DELETED } });
    expect(await race(id)).toHaveLength(1);
    const stored = await db.client.billingEvent.findUniqueOrThrow({ where: { id } });
    expect(stored.processedAt).not.toBeNull();
  });

  it('applies a brand new event once when deliveries race', async () => {
    expect(await race(`evt-${randomUUID()}`)).toHaveLength(1);
  });
});
