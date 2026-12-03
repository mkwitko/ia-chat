import {
  FailureKind,
  KnowledgeSource,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-79: the professional's reply becomes an answer, and "Resposta errada" is rated. Fictitious data.

let ctx: TestContext;
let cookie: string;
let tenantId: string;
let otherCookie: string;

beforeAll(async () => {
  ctx = await startTestApp();
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  otherCookie = await signUpVerified(ctx);
  await createTenant(ctx, otherCookie);
});
afterAll(() => ctx.app.close());

const url = (conversationId: string, messageId: string) =>
  `/api/conversations/${conversationId}/messages/${messageId}/learning`;
const get = (path: string, session = cookie) =>
  ctx.app.inject({ method: 'GET', url: path, headers: { cookie: session } });
const post = (path: string, payload: object, session = cookie) =>
  ctx.app.inject({ method: 'POST', url: path, payload, headers: { cookie: session } });

async function say(conversationId: string, author: MessageAuthor, text: string) {
  return ctx.db.withTenant(tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    const inbound = author === MessageAuthor.patient;
    const message = await tx.message.create({
      data: {
        tenantId,
        channelId,
        conversationId,
        direction: inbound ? MessageDirection.inbound : MessageDirection.outbound,
        author,
        type: MessageType.text,
        text,
        status: inbound ? MessageStatus.received : MessageStatus.sent,
      },
    });
    return message.id;
  });
}

const knowledge = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.knowledgeItem.findMany({ where: { source: KnowledgeSource.correction } }),
  );

describe('learn from the professional (H-79)', () => {
  it('drafts the question and reply anonymized, and saves only on confirm', async () => {
    const id = await newConversation(ctx, tenantId);
    await say(id, MessageAuthor.patient, 'Oi, sou o Paciente Fictício. Tem estacionamento?');
    const reply = await say(
      id,
      MessageAuthor.human,
      'Tem sim, Paciente, no subsolo. 11 98888-7777',
    );
    const draft = await get(url(id, reply));
    expect(draft.json()).toEqual({
      kind: 'reply',
      question: 'Oi, sou o [nome]. Tem estacionamento?',
      answer: 'Tem sim, [nome], no subsolo. [telefone]',
      healthRemoved: false,
    });
    expect(await knowledge()).toHaveLength(0);
    const saved = await post(url(id, reply), {
      question: 'Tem estacionamento?',
      answer: 'Tem sim, no subsolo.',
      saveAs: 'knowledge',
    });
    expect(saved.statusCode).toBe(200);
    expect(await knowledge()).toMatchObject([
      { question: 'Tem estacionamento?', answer: 'Tem sim, no subsolo.', active: true },
    ]);
  });

  it('never drafts nor stores the patient complaint', async () => {
    const id = await newConversation(ctx, tenantId);
    await say(id, MessageAuthor.patient, 'Estou com dor nas costas desde ontem, atende hoje?');
    const reply = await say(id, MessageAuthor.human, 'Atendo sim, às 15h.');
    const draft = (await get(url(id, reply))).json<{ question: string; healthRemoved: boolean }>();
    expect(draft).toMatchObject({ question: '', healthRemoved: true });
    const refused = await post(url(id, reply), {
      question: 'Tenho dor nas costas, atende hoje?',
      answer: 'Atendo sim.',
      saveAs: 'knowledge',
    });
    expect(refused.statusCode).toBe(422);
  });

  it('adds a tone example', async () => {
    const id = await newConversation(ctx, tenantId);
    await say(id, MessageAuthor.patient, 'Bom dia!');
    const reply = await say(id, MessageAuthor.human, 'Bom dia! Que bom falar com você 😊');
    const saved = await post(url(id, reply), {
      answer: 'Bom dia! Que bom falar com você 😊',
      saveAs: 'tone',
    });
    expect(saved.statusCode).toBe(200);
    const professional = await ctx.db.withTenant(tenantId, (tx) => tx.professional.findFirst());
    expect(professional?.messageExamples).toContain('Bom dia! Que bom falar com você 😊');
  });
});

describe('Resposta errada (H-79)', () => {
  it('rates an assistant answer and keeps only the reason', async () => {
    const id = await newConversation(ctx, tenantId);
    await say(id, MessageAuthor.patient, 'Aceita cartão?');
    const answer = await say(id, MessageAuthor.ai, 'Aceitamos só dinheiro.');
    expect((await get(url(id, answer))).json()).toMatchObject({ kind: 'rating', answer: '' });
    const saved = await post(url(id, answer), {
      question: 'Aceita cartão?',
      answer: 'Aceitamos cartão de débito e crédito.',
      saveAs: 'knowledge',
      reason: FailureKind.invented_fact,
    });
    expect(saved.statusCode).toBe(200);
    const ratings = await ctx.db.withTenant(tenantId, (tx) =>
      tx.answerRating.findMany({ where: { messageId: answer } }),
    );
    expect(ratings).toMatchObject([{ reason: FailureKind.invented_fact, conversationId: id }]);
  });

  it('refuses a reason on the professional own message, and another tenant', async () => {
    const id = await newConversation(ctx, tenantId);
    const own = await say(id, MessageAuthor.human, 'Oi!');
    const body = { saveAs: 'none', reason: FailureKind.too_long };
    expect((await post(url(id, own), body)).statusCode).toBe(404);
    const answer = await say(id, MessageAuthor.ai, 'Olá!');
    expect((await post(url(id, answer), body, otherCookie)).statusCode).toBe(404);
    expect((await get(url(id, answer), otherCookie)).statusCode).toBe(404);
  });
});
