import { randomUUID } from 'node:crypto';
import { dbUsageStore } from '@app/ai';
import type { ChannelSend } from '@app/channels';
import { encryptToken } from '@app/core';
import {
  ConversationControl,
  createDb,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BLANK_CHANGE } from '../../../../packages/core/src/config-text/fixture.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  freshCpf,
  grantAi,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-289: conversations, charges and results from the chat, through the real routes. Fictitious.

const CHAT = '/api/config-by-text/chat';
const APPLY = '/api/config-by-text/apply';
const KEY = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
const ANA = 'Ana Fictícia';
const SECRET_LINE = 'minha dor voltou ontem';
const steps: Step[] = [];
const sent: string[] = [];
let refuse = false;
const send: ChannelSend = (_tx, { text }) => {
  if (refuse) return Promise.reject(new Error('fora da janela'));
  sent.push(text);
  return Promise.resolve({ providerMessageId: `wamid.${randomUUID()}` });
};
const paymentsFetch: typeof fetch = (input) => {
  const url = input instanceof Request ? input.url : input.toString();
  const made = { id: `pay_${randomUUID()}`, status: 'PENDING', invoiceUrl: 'https://asaas.test/i' };
  return Promise.resolve(Response.json(url.endsWith('/customers') ? { id: 'cus_1' } : made));
};

let ctx: TestContext;
let cookie: string;
let tenantId: string;
let conversationId: string;
let prompts: () => string;

interface Reply {
  reply: string;
  changes: { change: object; title: string; before: string; after: string }[];
  lists: { title: string; lines: string[] }[];
  links: { to: string }[];
  answers: { answer: { queryId: string } }[];
}
const post = (url: string, payload: object) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const say = async (text: string, changes: object[], look: object | null = null) => {
  const raw = changes.map((change) => ({ ...BLANK_CHANGE, ...change }));
  steps.push({ text: JSON.stringify({ reply: 'Confira.', changes: raw, look, screens: [] }) });
  return (await post(CHAT, { messages: [{ role: 'owner', text }] })).json<Reply>();
};
const apply = async (changes: object[]) => (await post(APPLY, { changes })).json<object>();
const only = ({ changes }: Reply) => changes.map(({ change }) => change);
const control = async () =>
  ctx.db.withTenant(tenantId, async (tx) => {
    const found = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    return found.control;
  });

beforeAll(async () => {
  const fake = fakeGateway(steps, dbUsageStore(createDb(process.env.DATABASE_URL ?? '')));
  prompts = () => JSON.stringify(fake);
  ctx = await startTestApp(undefined, {
    simulatorGateway: fake.gateway,
    send,
    paymentsFetch,
    env: { ASAAS_API_KEY: 'parent-key', PAYMENTS_TOKEN_KEY: KEY },
  });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await grantAi(ctx, tenantId);
  conversationId = await newTalk();
});
afterAll(() => ctx.app.close());

/** Ana wrote last, and the assistant has the conversation. */
async function newTalk(): Promise<string> {
  const id = await newConversation(ctx, tenantId);
  await ctx.db.withTenant(tenantId, async (tx) => {
    const { contactId } = await tx.conversation.findUniqueOrThrow({ where: { id } });
    const data = { name: ANA, phoneE164: '+5511900001111' };
    await tx.contact.update({ where: { id: contactId }, data });
  });
  await patientWrites(id);
  return id;
}

describe('conversations from the chat', () => {
  it('nothing goes out before "Aplicar"; then the exact text does, and the owner has it', async () => {
    const reply = { kind: 'talk_reply', clients: ['ana'], value: 'Pode vir às 15h.' };
    const answer = await say('fala pra ana que pode vir às 15h', [reply]);
    expect(answer.changes[0]).toMatchObject({ after: 'Pode vir às 15h.' });
    expect(sent).toEqual([]);
    expect(await apply(only(answer))).toEqual({ applied: 1 });
    expect(sent).toEqual(['Pode vir às 15h.']);
    expect(await control()).toBe(ConversationControl.human);
  });

  it('a refused message says so and what went in before it stays in', async () => {
    const back = await say('devolve a ana', [{ kind: 'talk_return', clients: ['ana'] }]);
    const reply = await say('diz oi pra ana', [
      { kind: 'talk_reply', clients: ['ana'], value: 'Oi!' },
    ]);
    refuse = true;
    const both = await apply([...only(back), ...only(reply)]);
    const alone = await apply(only(reply));
    refuse = false;
    expect(both).toMatchObject({ applied: 1, error: 'not_sent' });
    expect(alone).toMatchObject({ applied: 0, error: 'not_sent' });
    expect(await control()).toBe(ConversationControl.ai);
  });

  it('lists who waits, without what they wrote', async () => {
    await apply(only(await say('eu falo com a ana', [{ kind: 'talk_take', clients: ['ana'] }])));
    await patientWrites(conversationId);
    const look = { at: 'waiting', fromDay: '', toDay: '' };
    const { lists } = await say('quem está esperando?', [], look);
    expect(lists[0]?.lines[0]).toContain(ANA);
    expect(JSON.stringify(lists)).not.toContain(SECRET_LINE);
  });
});

const patientWrites = (id: string) =>
  ctx.db.withTenant(tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({ where: { id } });
    await tx.message.create({
      data: {
        tenantId,
        channelId,
        conversationId: id,
        author: MessageAuthor.patient,
        direction: MessageDirection.inbound,
        status: MessageStatus.received,
        type: MessageType.text,
        text: SECRET_LINE,
      },
    });
  });

describe('charges and results from the chat', () => {
  const cpf = freshCpf();
  const charge = { kind: 'charge_add', clients: ['ana'], priceCents: 15_000, reason: 'sessão' };

  it('needs the approved account, then the CPF typed in the card', async () => {
    const early = await say('cobra 150 da ana, sessão', [charge]);
    expect(early.changes).toEqual([]);
    expect(early.links[0]?.to).toContain('recebimentos');
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.paymentAccount.create({
        data: {
          tenantId,
          asaasAccountId: `acc_${randomUUID()}`,
          walletId: 'w_1',
          apiKeyEnc: encryptToken('sub-key', KEY),
          webhookTokenHash: randomUUID(),
          status: 'approved',
        },
      }),
    );
    const [change] = only(await say('cobra 150 da ana, sessão', [charge]));
    expect(await apply([change ?? {}])).toMatchObject({ applied: 0 });
    expect(await apply([{ ...change, patientDocument: cpf }])).toEqual({ applied: 1 });
  });

  it('shows who owes and cancels the charge', async () => {
    const look = { at: 'charges', fromDay: '', toDay: '', who: 'ana' };
    const { lists } = await say('a ana pagou?', [], look);
    expect(lists[0]?.lines[0]).toContain('R$ 150,00 · sessão');
    const cancel = await say('cancela a cobrança da ana', [
      { kind: 'charge_cancel', clients: ['ana'] },
    ]);
    expect(await apply(only(cancel))).toEqual({ applied: 1 });
  });

  it('the numbers come from the results routes', async () => {
    const look = { at: 'results', fromDay: '', toDay: '', period: 'month' };
    const month = await say('como foi o mês?', [], look);
    expect(month.lists[0]?.lines).toContain('Compareceram: 0');
    const ask = await say('quem viu o preço?', [], { ...look, question: 'price_no_booking' });
    expect(ask.answers[0]?.answer.queryId).toBe('price_no_booking');
  });

  it('no message, waiting name or CPF reaches the model', async () => {
    await say(`cobra a ana, cpf ${cpf}`, []);
    expect(prompts()).not.toContain(SECRET_LINE);
    expect(prompts()).not.toContain(ANA);
    expect(prompts()).not.toContain(cpf);
  });
});
