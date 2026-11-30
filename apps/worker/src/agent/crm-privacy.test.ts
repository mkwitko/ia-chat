import { randomUUID } from 'node:crypto';
import { createDb } from '@app/db';
import { afterAll, expect, it } from 'vitest';
import { loadAgentInput } from './context.ts';

// H-58: the owner's tags and private note never reach the model's context. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 2 });
afterAll(() => db.client.$disconnect());

const NOTE = 'anotacao-privada-do-dono';
const TAG = 'etiqueta-privada';

it('keeps the notes and tags of a client out of the agent input', async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Privacidade (fictício)', slug: `crm-${randomUUID()}` },
  });
  const tenantId = tenant.id;
  const input = await db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Cliente', notes: NOTE, tags: [TAG] },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return loadAgentInput(tx, conversation.id, new Date());
  });
  const text = JSON.stringify(input);
  expect(text).not.toContain(NOTE);
  expect(text).not.toContain(TAG);
});
