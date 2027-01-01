import { Identity, PROMPT_VERSION } from '@app/ai';
import { Autonomy, IdentityMode, KnowledgeSource, MessageType, Plan } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, subscribePush, turnOf } from './agent-fixtures.ts';
import { AgentCopy, UrgencyClass, VisitNotice } from '@app/agent';
import { ToolName } from './tools.ts';
import { AgendaToolName } from './agenda-tools.ts';

const AWAY_PERSONA = {
  identity: Identity.assistant,
  assistantName: 'Lia',
  professionalName: 'Dr. Rafael Exemplo',
};

afterAll(() => db.client.$disconnect());

describe('conversation agent (E-13)', () => {
  it('answers urgency with the fixed emergency message and hands off, with no model call', async () => {
    const scope = await conversation({ autonomy: Autonomy.approve });
    const fake = scripted([]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['to com dor no peito agora']));
    expect(reply).toMatchObject({
      text: `${AgentCopy.emergency(false, UrgencyClass.physical)} Aqui é Lia, assistente virtual do consultório do Dr. Rafael Exemplo.`,
      handoff: true,
      mode: 'send',
      model: 'none',
    });
    expect(fake.prompts).toHaveLength(0);
  });

  it('says the professional was warned only when a push really reaches them', async () => {
    const scope = await conversation({ autonomy: Autonomy.approve });
    const urgent = turnOf(scope, ['to com dor no peito agora']);
    const noKeys = await agentWith(scripted([]).model, { pushEnabled: false })(urgent);
    expect(noKeys?.text).not.toContain('avisei');
    const noDevice = await agentWith(scripted([]).model, { pushEnabled: true })(urgent);
    expect(noDevice?.text).not.toContain('avisei');
    await subscribePush(scope.tenantId);
    const warned = await agentWith(scripted([]).model, { pushEnabled: true })(urgent);
    expect(warned?.text).toContain('Já avisei o profissional');
  });

  it('registers opt-out and ignores a lone sticker without calling the model', async () => {
    const scope = await conversation();
    const fake = scripted([]);
    expect(await agentWith(fake.model)(turnOf(scope, ['SAIR']))).toMatchObject({
      text: `${AgentCopy.optOutConfirmation} Aqui é Lia, assistente virtual do consultório do Dr. Rafael Exemplo.`,
    });
    const contact = await db.withTenant(scope.tenantId, (tx) =>
      tx.contact.findUniqueOrThrow({ where: { id: scope.contactId } }),
    );
    expect(contact.optOutAt).not.toBeNull();
    const log = await db.withTenant(scope.tenantId, (tx) =>
      tx.consentEvent.findMany({ where: { contactId: scope.contactId } }),
    );
    expect(log).toMatchObject([{ kind: 'opt_out', category: 'all', source: 'patient_message' }]);
    expect(await agentWith(fake.model)(turnOf(scope, [null], MessageType.sticker))).toBeNull();
    expect(fake.prompts).toHaveLength(0);
  });

  it('lets the client come back with "voltar", and only the client', async () => {
    const scope = await conversation();
    const fake = scripted([{ text: 'Claro, qual dia?' }]);
    await agentWith(fake.model)(turnOf(scope, ['SAIR']));
    expect((await agentWith(fake.model)(turnOf(scope, ['voltar'])))?.text).toContain(
      AgentCopy.optInConfirmation,
    );
    const contact = await db.withTenant(scope.tenantId, (tx) =>
      tx.contact.findUniqueOrThrow({ where: { id: scope.contactId } }),
    );
    expect(contact.optOutAt).toBeNull();
    const log = await db.withTenant(scope.tenantId, (tx) =>
      tx.consentEvent.findMany({ where: { contactId: scope.contactId, kind: 'opt_in' } }),
    );
    expect(log).toMatchObject([
      { category: 'all', source: 'patient_message', actorType: 'contact' },
    ]);
    // Not opted out: the word is an ordinary message for the model.
    expect((await agentWith(fake.model)(turnOf(scope, ['voltar'])))?.text).toContain('qual dia');
  });

  it('introduces the assistant in the first answer and sends the catalog in the prompt', async () => {
    const scope = await conversation({ patientSays: 'oi, quanto custa a avaliação?' });
    const fake = scripted([{ text: 'Oi! A avaliação custa R$ 180,00.' }]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['oi, quanto custa a avaliação?']));
    expect(reply?.text).toBe(
      'Bom dia! Aqui é Lia, assistente virtual do consultório do Dr. Rafael Exemplo. A avaliação custa R$ 180,00.',
    );
    expect(JSON.stringify(fake.prompts[0])).toContain('Avaliação (id:');
    expect(JSON.stringify(fake.prompts[0])).toContain('R$ 180,00');
  });

  it('still introduces itself when the checks block the first answer (lab batch 1)', async () => {
    const scope = await conversation();
    const fake = scripted([{ text: 'Custa R$ 99,00.' }, { text: 'Sai por R$ 99,00.' }]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['oi']));
    expect(reply).toMatchObject({ handoff: true, validationBlocked: true });
    expect(reply?.text).toBe(
      'Vou passar sua mensagem para o profissional, que vai te responder por aqui assim que puder. Aqui é Lia, assistente virtual do consultório do Dr. Rafael Exemplo.',
    );
  });

  it('H-120: a privacy refusal blocked twice gets the fixed refusal, not a handoff', async () => {
    const scope = await conversation();
    const fake = scripted([
      { text: 'Não posso passar o horário da Carla.' },
      { text: 'Não informo a consulta da Carla.' },
    ]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['que horas a Carla marcou?']));
    expect(reply).toMatchObject({ handoff: false, validationBlocked: true });
    expect(reply?.text).toContain(AgentCopy.otherPeople);
  });

  it('introduces itself according to the identity mode', () => {
    const persona = { assistantName: 'Assistente virtual', professionalName: 'Dra. Ana Exemplo' };
    expect(AgentCopy.identification({ ...persona, identity: Identity.assistant })).toBe(
      'Oi! Sou a assistente virtual do consultório da Dra. Ana Exemplo.',
    );
    expect(AgentCopy.identification({ ...persona, identity: Identity.clinic })).toBe(
      'Oi! Aqui é do consultório da Dra. Ana Exemplo.',
    );
    expect(AgentCopy.identification({ ...persona, identity: Identity.professional })).toBeNull();
    // Only a professional who really gets the push (E-16) is said to be warned.
    expect(AgentCopy.emergency(true)).toContain('Já avisei o profissional');
    expect(AgentCopy.emergency(false)).not.toContain('avisei');
    expect(AgentCopy.emergency(false)).toContain('192');
    // Lab daily 08/12/2026: the SAMU without "se for uma emergência"; no CVV for a bodily sign.
    expect(AgentCopy.emergency(false, UrgencyClass.physical)).not.toMatch(/se for uma emerg/i);
    expect(AgentCopy.emergency(false, UrgencyClass.physical)).not.toContain('188');
    // H-123: the CVV only for emotional distress.
    expect(AgentCopy.emergency(false)).not.toContain('188');
    expect(AgentCopy.emergency(false, UrgencyClass.emotional)).toContain('188');
    // H-119: in the professional mode the follow-up is in the first person, never "o profissional".
    for (const notified of [true, false]) {
      const own = AgentCopy.emergency(notified, UrgencyClass.physical, Identity.professional);
      expect(own).toContain('192');
      expect(own).toContain('te respondo por aqui');
      expect(own).not.toMatch(/profissional/i);
    }
  });

  it('speaks as the professional without any introduction in that mode', async () => {
    const scope = await conversation({
      identityMode: IdentityMode.professional,
      patientSays: 'oi, qual o valor?',
    });
    const reply = await agentWith(scripted([{ text: 'Oi! A avaliação custa R$ 180,00.' }]).model)(
      turnOf(scope, ['oi, qual o valor?']),
    );
    expect(reply?.text).toBe('Oi! A avaliação custa R$ 180,00.');
  });

  it('keeps the answer as a draft when the tenant approves before sending (RF-13)', async () => {
    const scope = await conversation({ autonomy: Autonomy.approve, answered: true });
    const reply = await agentWith(
      scripted([{ text: 'Posso ver os horários livres para você?' }]).model,
    )(turnOf(scope, ['tem horário?']));
    expect(reply).toMatchObject({
      text: 'Posso ver os horários livres para você?',
      mode: 'draft',
      handoff: false,
    });
  });

  it('approve mode keeps the effect tools: they only propose, the approval acts (H-84)', async () => {
    const scope = await conversation({
      autonomy: Autonomy.approve,
      answered: true,
      plan: Plan.agenda,
    });
    const fake = scripted([{ text: 'Tenho horários na segunda.' }]);
    await agentWith(fake.model)(turnOf(scope, ['quero agendar']));
    expect(fake.toolNames[0]).toEqual(
      expect.arrayContaining([AgendaToolName.availability, AgendaToolName.book, ToolName.handoff]),
    );
  });

  it('marks the handoff and records the unanswered question through the tools', async () => {
    const scope = await conversation({ answered: true });
    const fake = scripted([
      { tool: ToolName.unanswered, input: { pergunta: 'tem wi-fi na sala de espera?' } },
      { tool: ToolName.handoff, input: { motivo: 'paciente quer falar com o profissional' } },
      { text: 'Vou passar para o Dr. Rafael.' },
    ]);
    const reply = await agentWith(fake.model, { judge: { health: 0 } })(
      turnOf(scope, ['tem wifi? e quero falar com o doutor']),
    );
    expect(reply).toMatchObject({ handoff: true, text: 'Vou passar para o Dr. Rafael.' });
    const items = await db.withTenant(scope.tenantId, (tx) => tx.knowledgeItem.findMany());
    expect(items).toMatchObject([
      {
        question: 'tem wi-fi na sala de espera?',
        source: KnowledgeSource.unanswered,
        active: false,
      },
    ]);
  });

  it('hands off on an honest "não sei" alone (H-79)', async () => {
    const scope = await conversation({ answered: true });
    const fake = scripted([
      { tool: ToolName.unanswered, input: { pergunta: 'aceita cartão de débito?' } },
      { text: 'Vou confirmar com o profissional e te respondo por aqui.' },
    ]);
    const reply = await agentWith(fake.model, { judge: { health: 0 } })(
      turnOf(scope, ['aceita cartão de débito?']),
    );
    expect(reply).toMatchObject({ handoff: true });
  });

  it('hands off with the fixed notice when the turn is over its cost cap', async () => {
    const scope = await conversation({ answered: true });
    const reply = await agentWith(scripted([{ text: 'nunca chega aqui' }]).model, {
      caps: { turn: 0n, conversation: 1_000_000n, tenantMonth: 1_000_000n },
    })(turnOf(scope, ['oi']));
    expect(reply).toMatchObject({ handoff: true, model: 'none' });
  });

  it('with autonomy off makes no model and no judge call and sends the fixed away message (E-18b)', async () => {
    const scope = await conversation({ autonomy: Autonomy.off });
    const fake = scripted([]);
    // Jev would call this urgent; off means it is never asked.
    const reply = await agentWith(fake.model, { judge: { urgent: 0.99 } })(
      turnOf(scope, ['quero marcar uma consulta']),
    );
    expect(reply).toMatchObject({ mode: 'send', model: 'none', handoff: false, costMicroUsd: 0n });
    expect(reply?.text).toContain(AgentCopy.away(AWAY_PERSONA));
    expect(reply).not.toHaveProperty('urgent');
    expect(fake.prompts).toHaveLength(0);
  });

  it('with autonomy off the deterministic urgency word list still answers SAMU', async () => {
    const scope = await conversation({ autonomy: Autonomy.off });
    const fake = scripted([]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['to com dor no peito agora']));
    expect(reply).toMatchObject({ handoff: true, urgent: true, model: 'none' });
    expect(fake.prompts).toHaveLength(0);
  });

  it('answers a file alone with fixed text, tells the professional and goes on, no model (RN-22, H-305)', async () => {
    const scope = await conversation({ autonomy: Autonomy.auto, answered: true });
    // In the middle of a talk, by the agent's clock (H-308).
    await db.withTenant(scope.tenantId, (tx) =>
      tx.message.updateMany({ data: { createdAt: new Date('2027-01-04T11:50:00Z') } }),
    );
    const fake = scripted([]);
    const file = turnOf(scope, [null], MessageType.image);
    const reply = await agentWith(fake.model)(file);
    expect(reply).toMatchObject({
      text: AgentCopy.mediaReceived,
      handoff: false,
      model: 'none',
      visitNotice: VisitNotice.file,
    });
    // The next file of the same batch is not answered again, even after an introduction.
    const { tenantId, conversationId } = scope;
    await db.withTenant(tenantId, async (tx) => {
      const { channelId } = await tx.conversation.findUniqueOrThrow({
        where: { id: conversationId },
      });
      const text = `${AgentCopy.mediaReceived} Sou a assistente virtual.`;
      await tx.message.create({
        data: {
          ...{ tenantId, conversationId, channelId, text },
          ...{ direction: 'outbound', author: 'ai', type: 'text', status: 'sent' },
        },
      });
    });
    expect(await agentWith(fake.model)(file)).toBeNull();
    expect(fake.prompts).toHaveLength(0);
  });

  it('asks to resend when the audio could not be heard, and says when it was cut at 3 minutes', async () => {
    const scope = await conversation({ autonomy: Autonomy.auto, answered: true });
    const fake = scripted([{ text: 'Claro, qual dia?' }]);
    const lost = await agentWith(fake.model)(turnOf(scope, [null], MessageType.audio));
    expect(lost).toMatchObject({ text: AgentCopy.mediaUnavailable, handoff: false });
    const long = turnOf(scope, ['quero marcar uma consulta'], MessageType.audio);
    const reply = await agentWith(fake.model)({
      ...long,
      messages: long.messages.map((message) => ({ ...message, audioTruncated: true })),
    });
    expect(reply?.text).toBe(`Claro, qual dia?\n\n${AgentCopy.audioTruncated}`);
  });

  /** JOR-01: the turn keeps the fixed rules version the model read; fixed answers have none. */
  it('a model reply carries the prompt version, a fixed answer does not', async () => {
    const scope = await conversation();
    const reply = await agentWith(scripted([{ text: 'Claro, qual dia?' }]).model)(
      turnOf(scope, ['quero marcar']),
    );
    expect(reply?.promptVersion).toBe(PROMPT_VERSION);
    const fixed = await agentWith(scripted([]).model)(turnOf(scope, ['SAIR']));
    expect(fixed?.promptVersion).toBeUndefined();
  });
});
