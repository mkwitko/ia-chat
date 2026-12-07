import { toProviderPayment, type AsaasWebhookEvent } from '@app/core';
import { Prisma } from '../../generated/prisma/client.ts';
import type { Db } from '../index.ts';
import { applyPayment, markSubscriptionCancelled } from './apply.ts';

/** Waiting for a concurrent delivery to finish applying counts against this too. */
const LOCK_TIMEOUT_MS = 30_000;
const SUBSCRIPTION_DELETED = 'SUBSCRIPTION_DELETED';

export const EventOutcome = { applied: 'applied', duplicate: 'duplicate' } as const;
export type EventOutcome = (typeof EventOutcome)[keyof typeof EventOutcome];

/**
 * Stores the event id first (a retried delivery, Asaas retries until it gets a 200, is then
 * recognised), then applies it while holding that row's lock: a concurrent delivery waits, sees
 * processedAt set and answers "duplicate". An event stored but never applied (the first
 * delivery crashed: its transaction rolled back, the row stays unprocessed) is applied by the
 * retry. H-111.
 */
export async function handleBillingEvent(db: Db, event: AsaasWebhookEvent): Promise<EventOutcome> {
  await db.client.billingEvent.createMany({
    data: { id: event.id, type: event.event },
    skipDuplicates: true,
  });
  return db.client.$transaction(
    async (tx) => {
      const [row] = await tx.$queryRaw<{ processed_at: Date | null }[]>(
        Prisma.sql`select processed_at from billing_events where id = ${event.id} for update`,
      );
      if (row?.processed_at) return EventOutcome.duplicate;
      await applyEvent(db, event);
      await tx.billingEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } });
      return EventOutcome.applied;
    },
    { timeout: LOCK_TIMEOUT_MS },
  );
}

async function applyEvent(db: Db, event: AsaasWebhookEvent): Promise<void> {
  if (event.payment) await applyPayment(db.client, toProviderPayment(event.payment));
  else if (event.event === SUBSCRIPTION_DELETED && event.subscription)
    await markSubscriptionCancelled(db.client, event.subscription.id);
}
