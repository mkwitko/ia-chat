import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind } from '@app/channels';
import { ControlReason, ConversationControl, createDb, MessageAuthor } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { applyInboundEvents } from '../inbound/apply.ts';
import { realClock } from './clock.ts';
import { DeliveryMode, runTurn, TurnOutcome, type TurnDeps } from './turn.ts';

// H-220: another company's bot answering the assistant stops the assistant, quietly.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const BOT_MENU = 'Para resolver sua solicitação, acesse o autoatendimento (fictício).';
const OTHER_MENU = 'Desculpe, não entendi. Escreva só o assunto, por exemplo, "fatura".';
const PERSON = ['oi', 'quero marcar', 'amanhã', 'de manhã', 'pode ser 9h', 'ok', 'obrigado'];

const deps: TurnDeps = {
  clock: { ...realClock, sleep: () => Promise.resolve() },
  respond: () =>
    Promise.resolve({
      text: 'Aqui é do consultório.',
      model: 'fake',
      costMicroUsd: 0n,
      mode: DeliveryMode.send,
      handoff: false,
    }),
  send: () => Promise.resolve({ providerMessageId: `wamid.out.${randomUUID()}` }),
};

async function chat(texts: string[]) {
  const tenant = await db.client.tenant.create({
    data: { name: 'Robô (fictício)', slug: `bot-${randomUUID()}` },
  });
  const tenantId = tenant.id;
  const channel = await db.withTenant(tenantId, (tx) =>
    tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }),
  );
  const contact = { bsuid: `BR.${randomUUID()}` };
  const outcomes: TurnOutcome[] = [];
  for (const text of texts) {
    const { turns } = await db.withTenant(tenantId, (tx) =>
      applyInboundEvents(tx, {
        tenantId,
        channelId: channel.id,
        events: [
          {
            kind: InboundKind.message,
            providerMessageId: `wamid.${randomUUID()}`,
            contact,
            at: new Date(),
            content: { type: ContentType.text, text },
          },
        ],
      }),
    );
    for (const request of turns) outcomes.push(await runTurn(db, { tenantId, ...request }, deps));
  }
  const state = await db.withTenant(tenantId, async (tx) => ({
    conversation: await tx.conversation.findFirstOrThrow(),
    replies: await tx.message.count({ where: { author: MessageAuthor.ai } }),
  }));
  return { outcomes, ...state };
}

describe('bot loop (H-220)', () => {
  it('stops after four replies when the other side repeats a long text', async () => {
    const bot = ['Olá!', OTHER_MENU, BOT_MENU, BOT_MENU, OTHER_MENU, BOT_MENU, BOT_MENU];
    const { replies, conversation, outcomes } = await chat(bot);
    expect(replies).toBe(4);
    expect(outcomes.at(-1)).toBe(TurnOutcome.stale);
    expect(conversation).toMatchObject({
      control: ConversationControl.human,
      controlReason: ControlReason.system,
      pauseExpiresAt: null,
    });
  });

  it('stops a bot that varies its text: long answers seconds after each reply (H-251)', async () => {
    const line = (protocol: number) =>
      `Seu atendimento número ${String(protocol)} foi registrado (fictício). Aguarde.`;
    const { replies, conversation } = await chat([line(1), line(2), line(3), line(4)]);
    expect(replies).toBe(2);
    expect(conversation.controlReason).toBe(ControlReason.system);
  });

  it('keeps answering a quick person whose short words repeat', async () => {
    const { replies, conversation } = await chat([...PERSON, 'ok']);
    expect(replies).toBe(PERSON.length + 1);
    expect(conversation.control).toBe(ConversationControl.ai);
  });
});
