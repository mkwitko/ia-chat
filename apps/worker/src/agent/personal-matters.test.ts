import { HANDOFF_SELLER, ToolName, VisitNotice } from '@app/agent';
import { OutsideAnswer, ReadingKind } from '@app/core';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { echoesFarewell } from './farewell.ts';
import { toModelMessage } from './model-message.ts';

// H-311: what is not the clinic's goes to the professional, and a goodbye ends. Fictitious texts.

afterAll(() => db.client.$disconnect());

/** The clock of agentWith. */
const NOW = new Date('2027-01-04T12:00:00Z').getTime();
const MINUTE = 60_000;
const BYE = 'Por nada! Qualquer dúvida fico à disposição.';

async function afterReply(before: string, says: string, minutesAgo: number) {
  const scope = await conversation({ patientSays: 'oi' });
  await db.withTenant(scope.tenantId, async (tx) => {
    await tx.message.deleteMany();
    const { id: channelId } = await tx.channel.findFirstOrThrow();
    const base = {
      ...{ tenantId: scope.tenantId, conversationId: scope.conversationId, channelId },
      ...{ type: MessageType.text, status: MessageStatus.received },
    };
    await tx.message.createMany({
      data: [
        {
          ...{ ...base, direction: MessageDirection.outbound, author: MessageAuthor.ai },
          ...{ text: before, createdAt: new Date(NOW - minutesAgo * MINUTE) },
        },
        {
          ...{ ...base, direction: MessageDirection.inbound, author: MessageAuthor.patient },
          ...{ text: says, createdAt: new Date(NOW) },
        },
      ],
    });
  });
  const { model, prompts } = scripted([{ text: 'Certo!' }]);
  return { reply: await agentWith(model)(turnOf(scope, [says])), calls: prompts.length };
}

describe('one goodbye is enough', () => {
  it.each(['Blz', 'Grato amigo', 'Pra nós 🙏', 'Ok obg', '🙏🏼', 'Obrigada, feliz ano novo!'])(
    'an echo: %s',
    (text) => {
      expect(echoesFarewell(text, BYE)).toBe(true);
    },
  );

  it.each([
    'obrigada, mas não vou conseguir ir amanhã',
    'ok, pode ser às 9h',
    'sim',
    'não',
    'tá bom?',
    'dia 5',
    '',
  ])('still answered: "%s"', (text) => {
    expect(echoesFarewell(text, BYE)).toBe(false);
  });

  it.each(['Tenho terça às 9h ou 13h. Qual fica melhor?', 'Marcado para terça, às 9h.', ''])(
    'an "ok" to "%s" is an answer',
    (before) => {
      expect(echoesFarewell('ok', before)).toBe(false);
    },
  );

  it('no model call for the echo; later the same words open a new talk', async () => {
    expect(await afterReply(BYE, 'Blz', 1)).toEqual({ reply: null, calls: 0 });
    expect((await afterReply(BYE, 'Bom dia', 90)).calls).toBe(1);
    expect((await afterReply('Marcado para terça, às 9h.', 'Obrigada', 1)).calls).toBe(1);
  });
});

describe('a seller passed on', () => {
  const pass = {
    tool: ToolName.handoff,
    input: { motivo: 'proposta comercial', categoria: 'outra_empresa' },
  };
  const offer = async (times: number, businessProfile: object = {}, text = 'Certo.') => {
    const scope = await conversation({ patientSays: 'Vendemos um sistema. Posso apresentar?' });
    const where = { id: scope.tenantId };
    await db.client.tenant.update({ where, data: { businessProfile } });
    const steps = [...Array.from({ length: times }, () => pass), { text }];
    const { model, prompts } = scripted(steps);
    const reply = await agentWith(model)(turnOf(scope, ['Vendemos um sistema.']));
    return { handoff: reply?.handoff, prompts: JSON.stringify(prompts) };
  };

  it('is sent back once when the clinic declines sellers, and goes on the second call', async () => {
    const once = await offer(1);
    expect(once.handoff).toBe(false);
    expect(once.prompts).toContain(HANDOFF_SELLER.erro);
    expect((await offer(2)).handoff).toBe(true);
    expect((await offer(2, {}, 'Agradeço, mas não tenho interesse.')).handoff).toBe(false);
  });

  it('goes at once when the clinic wants to hear them', async () => {
    expect((await offer(1, { salesOffers: OutsideAnswer.pass })).handoff).toBe(true);
  });
});

describe('a fundraiser or an invitation in a picture', () => {
  it('gets no answer, and the professional is told', async () => {
    const scope = await conversation({ answered: true });
    const turn = turnOf(scope, [null], MessageType.image);
    const messages = turn.messages.map((one) => ({ ...one, file: { kind: ReadingKind.appeal } }));
    const { model, prompts } = scripted([]);
    const reply = await agentWith(model, { judge: { needed: 1 } })({ ...turn, messages });
    expect(reply).toMatchObject({ silent: true, visitNotice: VisitNotice.file });
    expect(prompts).toHaveLength(0);
  });

  it('is named in the history, so the next message makes sense', () => {
    const row = { author: MessageAuthor.patient, type: MessageType.image, text: null };
    const media = { mediaId: 'm', mime: 'image/png', state: 'stored', file: { kind: 'appeal' } };
    const message = { ...row, media, quotedProviderId: null, edited: false };
    expect(JSON.stringify(toModelMessage(message, new Map()))).toContain('vaquinha');
  });
});
