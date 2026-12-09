import { randomUUID } from 'node:crypto';
import { AgendaToolName, PROPOSAL_KEY, ToolName } from '@app/agent';
import {
  AgendaError,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  Plan,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { conversationTools } from './tools.ts';
import {
  ALL_TOOL_FEATURES,
  createToolDb,
  MONDAY_9,
  NEXT_TURN,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';
import { EFFECT_TOOLS, INTENT_TOOLS, PROPOSAL_TOOLS, READ_TOOLS } from './tool-policy.ts';

// JOR-01 (H-125): the list of effect tools is closed. Every tool the model can get is classified;
// every effect tool writes nothing on a stale turn; in approve mode the agenda actions only propose.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const LATER = new Date('2027-01-01T12:10:00Z');
const MONDAY_10 = '2027-01-04T10:00:00-03:00';
const MONDAY_11 = '2027-01-04T11:00:00-03:00';
const OTHER_NAME = 'Outro Nome';

const byName = (a: string, b: string) => a.localeCompare(b);

let base: ToolBase;
let appointmentId = '';

beforeEach(async () => {
  base = await toolTenant(db);
  const call = (name: string, input: object, now = NEXT_TURN) =>
    runTool(base, { name, input }, { now });
  await call(
    AgendaToolName.availability,
    { servico: 'sessao', a_partir_de: '2027-01-01' },
    OFFER_TIME,
  );
  const booked = await call(AgendaToolName.book, {
    servico: 'Sessão',
    inicio: MONDAY_9,
    nome_paciente: PATIENT_NAME,
    confirmado: true,
  });
  appointmentId = (booked.agendamento as { id: string }).id;
  await db.withTenant(base.tenantId, async (tx) => {
    await tx.depositSettings.create({
      data: {
        tenantId: base.tenantId,
        pixKey: 'pix@exemplo.test',
        receiverName: 'Exemplo',
        city: 'Cidade',
      },
    });
  });
  // Spec 04: the cancellation was asked before the person's answer.
  await says('Quer cancelar a sessão de segunda?', MessageAuthor.ai);
  await says(`meu nome é ${OTHER_NAME}, pode ser às 10h ou às 11h`);
});

/** One message of the person in this turn (after the fixture's, before any reply), or a reply. */
const says = (text: string, author: MessageAuthor = MessageAuthor.patient) =>
  db.withTenant(base.tenantId, async (tx) => {
    const conversation = await tx.conversation.findUniqueOrThrow({
      where: { id: base.conversationId },
    });
    await tx.message.create({
      data: {
        tenantId: base.tenantId,
        channelId: conversation.channelId,
        conversationId: conversation.id,
        type: MessageType.text,
        direction:
          author === MessageAuthor.patient ? MessageDirection.inbound : MessageDirection.outbound,
        author,
        text,
        status: author === MessageAuthor.patient ? MessageStatus.received : MessageStatus.sent,
      },
    });
  });

/** A valid call of every effect tool, against the fixture (one booked appointment). */
const effectInputs = (): Record<string, object> => ({
  [AgendaToolName.book]: {
    servico: 'Sessão',
    inicio: MONDAY_10,
    nome_paciente: PATIENT_NAME,
    confirmado: true,
  },
  [AgendaToolName.reschedule]: {
    agendamento: appointmentId,
    novo_inicio: MONDAY_11,
    confirmado: true,
  },
  [AgendaToolName.cancel]: { agendamento: appointmentId, confirmado: true },
  [AgendaToolName.confirm]: { agendamento: appointmentId },
  [AgendaToolName.waitlist]: {
    servico: 'sessao',
    de: '2027-01-04',
    ate: '2027-01-08',
    confirmado: true,
  },
  [AgendaToolName.bookingLink]: {},
  [ToolName.rename]: { nome: OTHER_NAME },
  [ToolName.email]: { email: 'paciente@exemplo.test' },
  [ToolName.preference]: { servico: 'Sessão' },
  [ToolName.preregistration]: { data_nascimento: '1990-05-01' },
  [ToolName.unanswered]: { pergunta: 'Tem estacionamento?' },
  [ToolName.pixCharge]: { tipo: 'sessao', nome: 'Sessão' },
});

/** Everything an effect tool could write. */
const written = () =>
  db.withTenant(base.tenantId, async (tx) => ({
    appointments: await tx.appointment.findMany({
      select: { id: true, status: true, startsAt: true },
      orderBy: { id: 'asc' },
    }),
    waitlist: await tx.slotWaitlistEntry.count(),
    questions: await tx.knowledgeItem.count(),
    charges: await tx.sessionCharge.count(),
    links: await tx.bookingLink.count(),
    facts: await tx.contactFact.count(),
    contact: await tx.contact.findUniqueOrThrow({
      where: { id: base.contactId },
      select: { name: true, email: true, birthDate: true },
    }),
  }));

describe('closed list of tools (H-125)', () => {
  it('every tool the model can get is classified once', () => {
    const tools = conversationTools(
      { ...base, now: NEXT_TURN, turnId: randomUUID(), effects: { handoff: false } },
      { plan: Plan.pro },
    );
    const classified = [...READ_TOOLS, ...EFFECT_TOOLS, ...INTENT_TOOLS];
    expect(new Set(classified).size).toBe(classified.length);
    expect(Object.keys(tools).sort(byName)).toEqual([...classified].sort(byName));
    expect(base.features).toBe(ALL_TOOL_FEATURES);
  });

  it('the agenda actions are the proposal tools, all of them effects', () => {
    for (const name of PROPOSAL_TOOLS) expect(EFFECT_TOOLS).toContain(name);
    expect(Object.keys(effectInputs()).sort(byName)).toEqual([...EFFECT_TOOLS].sort(byName));
  });

  it('on a stale turn no effect tool writes anything', async () => {
    await db.withTenant(base.tenantId, (tx) =>
      tx.conversation.update({ where: { id: base.conversationId }, data: { turnVersion: 1 } }),
    );
    const before = await written();
    for (const [name, input] of Object.entries(effectInputs())) {
      const out = await runTool(base, { name, input }, { now: LATER });
      // registrar_duvida_sem_resposta only hands over (applied under the send lock).
      if (name !== ToolName.unanswered)
        expect({ name, erro: out.erro }).toEqual({ name, erro: AgendaError.turnChanged });
      expect(await written()).toEqual(before);
    }
  });

  it('in approve mode the agenda actions only propose', async () => {
    const before = await written();
    for (const name of PROPOSAL_TOOLS) {
      const effects = { handoff: false };
      const input = effectInputs()[name] ?? {};
      const out = await runTool(base, { name, input }, { now: LATER, effects, proposeOnly: true });
      expect({ name, proposed: PROPOSAL_KEY in out }).toEqual({ name, proposed: true });
      expect(effects).toHaveProperty('proposal');
    }
    expect(await written()).toEqual(before);
  });
});

describe('authorization withdrawn in the turn (H-142)', () => {
  it('every effect tool refuses and writes nothing; the handoff still works', async () => {
    await says('Espera, não marca ainda. Quero falar com o profissional.');
    const before = await written();
    for (const [name, input] of Object.entries(effectInputs())) {
      const out = await runTool(base, { name, input }, { now: LATER });
      if (name !== ToolName.unanswered)
        expect({ name, erro: out.erro }).toEqual({ name, erro: 'autorizacao_retirada' });
    }
    expect({ ...(await written()), questions: 0 }).toEqual({ ...before, questions: 0 });
    const effects = { handoff: false };
    await runTool(base, { name: ToolName.handoff, input: { motivo: 'pediu' } }, { effects });
    expect(effects.handoff).toBe(true);
  });

  it.each(['espera um pouco que vou ver... ok pode marcar às 10h', 'não, pode marcar sim'])(
    'a go-ahead after the hesitation books: %s',
    async (text) => {
      await says(text);
      const input = effectInputs()[AgendaToolName.book] ?? {};
      const out = await runTool(base, { name: AgendaToolName.book, input }, { now: LATER });
      expect(out.erro).toBeUndefined();
    },
  );
});
