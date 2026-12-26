import { randomUUID } from 'node:crypto';
import { createDb } from '@app/db';
import { afterAll, expect, it } from 'vitest';
import { dbUsageStore } from './usage-store.ts';

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const DAY_MS = 86_400_000;
const COST = 200_000n;

it('counts only the last 24 h of a conversation against its cap (H-243)', async () => {
  const { id: tenantId } = await db.client.tenant.create({
    data: { name: 'Uso (fictício)', slug: `uso-${randomUUID()}` },
  });
  const conversationId = await db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return conversation.id;
  });
  const used = (createdAt: Date) =>
    db.withTenant(tenantId, (tx) =>
      tx.aiUsage.create({
        data: {
          tenantId,
          conversationId,
          task: 'conversation',
          provider: 'fake',
          model: 'fake',
          inputTokens: 1,
          cachedInputTokens: 0,
          outputTokens: 1,
          costMicroUsd: COST,
          createdAt,
        },
      }),
    );
  await used(new Date(Date.now() - 2 * DAY_MS));
  await used(new Date());
  const monthStart = new Date(Date.now() - 30 * DAY_MS);
  const spend = await dbUsageStore(db).spend({ tenantId, conversationId, monthStart });
  expect(spend).toMatchObject({ conversation: COST, tenantMonth: 2n * COST });
});
