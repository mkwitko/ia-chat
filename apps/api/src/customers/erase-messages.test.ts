import { randomUUID } from 'node:crypto';
import {
  ContactFactKind,
  DayPeriod,
  FactSource,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@app/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// RF-61 (spec 06): erasing one contact's message texts and media on a data-subject request.
// Fictitious data only.

const SECRET = 'texto fictício';
const DAY_MS = 86_400_000;
const store = { signedUrl: () => 'x', delete: vi.fn(() => Promise.resolve()) };

let ctx: TestContext;
let owner: string;
let tenantId: string;
let contactId: string;
let otherContactId: string;

async function seedContact(withMedia: boolean) {
  return ctx.db.withTenant(tenantId, async (tx) => {
    const channel =
      (await tx.channel.findFirst()) ??
      (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }));
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Pessoa Fictícia' },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id, summary: 'resumo' },
    });
    await tx.message.create({
      data: {
        tenantId,
        conversationId: conversation.id,
        channelId: channel.id,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        type: withMedia ? MessageType.audio : MessageType.text,
        status: MessageStatus.received,
        text: SECRET,
        ...(withMedia
          ? {
              media: {
                mediaId: 'm',
                mime: 'audio/ogg',
                state: 'stored',
                key: `tenants/${tenantId}/m.ogg`,
              },
            }
          : {}),
      },
    });
    // JOR-03 (H-127): a preference the client said goes with the request.
    await tx.contactFact.create({
      data: {
        tenantId,
        contactId: contact.id,
        kind: ContactFactKind.preferred_period,
        source: FactSource.patient,
        period: DayPeriod.morning,
        expiresAt: new Date(Date.now() + DAY_MS),
      },
    });
    return contact.id;
  });
}

beforeAll(async () => {
  ctx = await startTestApp(undefined, { mediaStore: store });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  contactId = await seedContact(true);
  otherContactId = await seedContact(false);
});
afterAll(() => ctx.app.close());

const erase = (id: string, cookie = owner) =>
  ctx.app.inject({ method: 'DELETE', url: `/api/customers/${id}/messages`, headers: { cookie } });
const messagesOf = (id: string) =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.message.findMany({ where: { conversation: { contactId: id } } }),
  );

describe('erase a contact message content', () => {
  it('nulls text and media, deletes the object, keeps metadata, leaves others alone', async () => {
    expect((await erase(contactId)).statusCode).toBe(204);
    const [row] = await messagesOf(contactId);
    expect(row).toMatchObject({ text: null, type: MessageType.audio });
    expect(row?.redactedAt).not.toBeNull();
    expect(store.delete).toHaveBeenCalledWith(`tenants/${tenantId}/m.ogg`);
    expect((await messagesOf(otherContactId))[0]?.text).toBe(SECRET);
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entityId: contactId } }),
    );
    expect(JSON.stringify(audits)).not.toContain(SECRET);
    expect(audits).toHaveLength(1);
    const facts = (id: string) =>
      ctx.db.withTenant(tenantId, (tx) => tx.contactFact.count({ where: { contactId: id } }));
    expect([await facts(contactId), await facts(otherContactId)]).toEqual([0, 1]);
  });

  it('is idempotent and 404 for an unknown contact', async () => {
    expect((await erase(contactId)).statusCode).toBe(204);
    expect((await erase(randomUUID())).statusCode).toBe(404);
  });
});
