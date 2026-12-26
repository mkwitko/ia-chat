import { randomUUID } from 'node:crypto';
import {
  AppointmentCreator,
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

// H-254 (RF-60, RF-61): the copy and the end of one person's data. Fictitious data only.

const SECRET = 'texto fictício';
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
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

const call = (method: 'GET' | 'DELETE', url: string, cookie = owner) =>
  ctx.app.inject({ method, url: `/api/customers/${url}`, headers: { cookie } });

async function book(startsAt: Date) {
  return ctx.db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    return tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        createdBy: AppointmentCreator.human,
        attendeeName: 'Pessoa Fictícia',
      },
    });
  });
}

describe('data-subject requests', () => {
  it('exports the record and the messages, of this person only', async () => {
    const { text } = (await call('GET', `${contactId}/export`)).json<{ text: string }>();
    expect(text).toContain('Nome: Pessoa Fictícia');
    expect(text).toContain(`Cliente: ${SECRET}`);
    expect((await call('GET', `${randomUUID()}/export`)).statusCode).toBe(404);
  });

  it('refuses to erase while an appointment is still to come', async () => {
    const upcoming = await book(new Date(Date.now() + DAY_MS));
    expect((await call('DELETE', contactId)).json()).toEqual({ error: 'has_upcoming' });
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.appointment.delete({ where: { id: upcoming.id } }),
    );
  });

  it('erases the identity, keeps the visit, and leaves the others alone', async () => {
    const past = await book(new Date(Date.now() - DAY_MS));
    expect((await call('DELETE', contactId)).statusCode).toBe(200);
    const { contact, visit, audits } = await ctx.db.withTenant(tenantId, async (tx) => ({
      contact: await tx.contact.findUniqueOrThrow({ where: { id: contactId } }),
      visit: await tx.appointment.findUniqueOrThrow({ where: { id: past.id } }),
      audits: await tx.auditLog.findMany({ where: { entityId: contactId } }),
    }));
    expect(contact).toMatchObject({ name: null, phoneE164: null, phoneKey: null });
    expect(contact.optOutAt).not.toBeNull();
    expect(visit.attendeeName).toBeNull();
    expect(JSON.stringify(audits)).not.toContain('Fictícia');
    const listed = (await ctx.app.inject({ url: '/api/customers', headers: { cookie: owner } }))
      .json<{ id: string }[]>()
      .map(({ id }) => id);
    expect(listed).toEqual([otherContactId]);
    const inbox = await ctx.app.inject({ url: '/api/conversations', headers: { cookie: owner } });
    expect(inbox.json()).toHaveLength(1);
    for (const url of [contactId, `${contactId}/export`])
      expect((await call('GET', url)).statusCode).toBe(404);
    expect((await call('DELETE', contactId)).statusCode).toBe(404);
  });
});
