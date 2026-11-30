import { randomUUID } from 'node:crypto';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType, ReadingKind } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-53: a document reading is a suggestion; the professional accepts it field by field.
// Fictitious data only.

const FIELDS = { fullName: 'Maria Ficticia', cpf: '52998224725', birthDate: '1990-05-17' };

let ctx: TestContext;
let owner: string;
let tenantId: string;
let contactId: string;

async function reading(kind: ReadingKind = ReadingKind.id_document, data: object = FIELDS) {
  return ctx.db.withTenant(tenantId, async (tx) => {
    const conversation = await tx.conversation.findFirstOrThrow({ where: { contactId } });
    const message = await tx.message.create({
      data: {
        tenantId,
        conversationId: conversation.id,
        channelId: conversation.channelId,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        type: MessageType.image,
        status: MessageStatus.received,
      },
    });
    const row = await tx.imageReading.create({
      data: {
        tenantId,
        contactId,
        messageId: message.id,
        kind,
        data,
      },
    });
    return row.id;
  });
}

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  contactId = await ctx.db.withTenant(tenantId, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Maria' },
    });
    await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return contact.id;
  });
});
afterAll(() => ctx.app.close());

const url = (id = '') => [`/api/customers/${contactId}/readings`, id].filter(Boolean).join('/');
const get = (cookie = owner) => ctx.app.inject({ method: 'GET', url: url(), headers: { cookie } });
const decide = (id: string, accept: string[], cookie = owner) =>
  ctx.app.inject({ method: 'POST', url: url(id), headers: { cookie }, payload: { accept } });
const contact = () =>
  ctx.db.withTenant(tenantId, (tx) => tx.contact.findUniqueOrThrow({ where: { id: contactId } }));

describe('document readings', () => {
  it('shows the suggestion next to what the record has', async () => {
    await reading();
    const view = (await get()).json<{ documents: { fields: object; current: object }[] }>();
    expect(view.documents).toHaveLength(1);
    expect(view.documents[0]).toMatchObject({
      fields: FIELDS,
      current: { fullName: 'Maria', cpf: null, birthDate: null },
    });
  });

  it('copies only the accepted fields and keeps the values out of the audit', async () => {
    const id = await reading();
    expect((await decide(id, ['cpf', 'birthDate'])).statusCode).toBe(200);
    const row = await contact();
    expect(row).toMatchObject({ name: 'Maria', document: FIELDS.cpf });
    expect(row.birthDate?.toISOString().slice(0, 10)).toBe(FIELDS.birthDate);
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'image_reading' } }),
    );
    expect(JSON.stringify(audits)).not.toContain(FIELDS.cpf);
    expect((await decide(id, ['fullName'])).statusCode).toBe(404);
  });

  it('dismisses with an empty list, and the receptionist may not decide', async () => {
    const id = await reading();
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await decide(id, [], receptionist)).statusCode).toBe(403);
    expect((await decide(id, [])).statusCode).toBe(200);
    expect((await contact()).name).toBe('Maria');
  });
});

describe('exam summaries (health data)', () => {
  const SUMMARY = 'Pedido de ressonância da coluna lombar, de 02/01/2027.';
  const exams = (cookie = owner) =>
    ctx.app.inject({
      method: 'GET',
      url: `/api/customers/${contactId}/exams`,
      headers: { cookie },
    });

  it('shows the summary to the owner only, never in the audit, and erases it on request', async () => {
    const id = await reading(ReadingKind.medical_request, { summary: SUMMARY });
    expect((await exams()).json<{ exams: { summary: string }[] }>().exams[0]?.summary).toBe(
      SUMMARY,
    );
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await exams(receptionist)).statusCode).toBe(403);
    const url = `/api/customers/${contactId}/exams/${id}`;
    const erased = await ctx.app.inject({ method: 'DELETE', url, headers: { cookie: owner } });
    expect(erased.statusCode).toBe(204);
    expect((await exams()).json<{ exams: unknown[] }>().exams).toEqual([]);
    const audits = await ctx.db.withTenant(tenantId, (tx) => tx.auditLog.findMany());
    expect(JSON.stringify(audits)).not.toContain('ressonância');
  });

  it('keeps summaries out of the document suggestions', async () => {
    await reading(ReadingKind.medical_request, { summary: SUMMARY });
    expect(JSON.stringify((await get()).json())).not.toContain('ressonância');
  });
});
