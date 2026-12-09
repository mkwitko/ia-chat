import { randomUUID } from 'node:crypto';
import {
  AgendaError,
  AppointmentCreator,
  AppointmentStatus,
  bookAppointment,
  ConversationControl,
  createDb,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  Plan,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { ToolName, conversationTools, type ToolContext } from './tools.ts';

/** H-122: a contact with a name on file; booking never asks it again. */
const PATIENT_NAME = 'Paciente Fictício';

// Spec 03, "Trava de envio" for side effects: a tool's write re-checks control and
// turn_version inside its transaction. Database, no model.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const OFFER_TIME = new Date('2027-01-01T12:00:00Z');
const NEXT_TURN = new Date('2027-01-01T12:05:00Z');
const MONDAY_9 = '2027-01-04T09:00:00-03:00';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let base: Omit<ToolContext, 'now' | 'turnId' | 'effects'>;
let tenantId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Trava (fictício)', slug: `tg-${randomUUID()}`, plan: Plan.agenda },
  });
  tenantId = tenant.id;
  base = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: PATIENT_NAME },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return {
      db,
      tenantId,
      contactId: contact.id,
      conversationId: conversation.id,
      turnVersion: 0,
      timezone: 'America/Sao_Paulo',
      health: () => Promise.resolve(false),
    };
  });
});

type Execute = (input: object, options: object) => Promise<Record<string, unknown>>;

function run(
  name: string,
  input: object,
  { now = NEXT_TURN, turnId = randomUUID() }: { now?: Date; turnId?: string } = {},
) {
  const tools = conversationTools(
    { ...base, now, turnId, effects: { handoff: false } },
    { plan: Plan.agenda },
  );
  const execute = tools[name]?.execute as Execute;
  return execute(input, { toolCallId: 'call', messages: [], context: {} });
}

const offer = () =>
  run(
    AgendaToolName.availability,
    { servico: 'sessao', a_partir_de: '2027-01-01' },
    { now: OFFER_TIME },
  );
const book = (turnId: string = randomUUID()) =>
  run(
    AgendaToolName.book,
    { servico: 'Sessão', inicio: MONDAY_9, nome_paciente: PATIENT_NAME, confirmado: true },
    { turnId },
  );
const appointmentCount = () => db.withTenant(tenantId, (tx) => tx.appointment.count());
const liveIds = async () =>
  (await db.withTenant(tenantId, (tx) => tx.appointment.findMany())).map((one) => one.id);
const changeConversation = (data: { turnVersion?: number; control?: ConversationControl }) =>
  db.withTenant(tenantId, (tx) =>
    tx.conversation.update({ where: { id: base.conversationId }, data }),
  );

describe('stale turn guard for effect tools', () => {
  it('books normally while the conversation is unchanged', async () => {
    await offer();
    expect(await book()).toHaveProperty('agendamento');
    expect(await appointmentCount()).toBe(1);
  });

  it('a new message bumped the version mid-turn: nothing is booked', async () => {
    await offer();
    await changeConversation({ turnVersion: 1 });
    const out = await book();
    expect(out.erro).toBe(AgendaError.turnChanged);
    expect(out).toHaveProperty('instrucao');
    expect(await appointmentCount()).toBe(0);
  });

  /** H-122: atualizar_nome only takes a name the person gave as their own. */
  const saidOwnName = (text: string) =>
    db.withTenant(tenantId, async (tx) => {
      const conversation = await tx.conversation.findUniqueOrThrow({
        where: { id: base.conversationId },
      });
      await tx.message.create({
        data: {
          tenantId,
          channelId: conversation.channelId,
          conversationId: conversation.id,
          type: MessageType.text,
          direction: MessageDirection.inbound,
          author: MessageAuthor.patient,
          text,
          status: MessageStatus.received,
        },
      });
    });

  it('a human took over: no booking and no contact write', async () => {
    await offer();
    await saidOwnName('meu nome é Outro Nome, pode ser às 9h');
    await changeConversation({ control: ConversationControl.human });
    expect((await book()).erro).toBe(AgendaError.turnChanged);
    const renamed = await run(ToolName.rename, { nome: 'Outro Nome' });
    expect(renamed.erro).toBe(AgendaError.turnChanged);
    const contact = await db.withTenant(tenantId, (tx) =>
      tx.contact.findUniqueOrThrow({ where: { id: base.contactId } }),
    );
    expect(contact.name).toBe(PATIENT_NAME);
    expect(await appointmentCount()).toBe(0);
  });

  it('cancel, move and confirm on a stale turn change nothing', async () => {
    await offer();
    await book();
    const [id = ''] = await liveIds();
    await changeConversation({ turnVersion: 1 });
    const later = new Date('2027-01-01T12:10:00Z');
    const outs = await Promise.all([
      run(AgendaToolName.cancel, { agendamento: id, confirmado: true }, { now: later }),
      run(
        AgendaToolName.reschedule,
        {
          agendamento: id,
          novo_inicio: '2027-01-04T10:00:00-03:00',
          confirmado: true,
        },
        { now: later },
      ),
      run(AgendaToolName.confirm, { agendamento: id }, { now: later }),
    ]);
    expect(outs.map((out) => out.erro)).toEqual(Array(3).fill(AgendaError.turnChanged));
    const after = await db.withTenant(tenantId, (tx) =>
      tx.appointment.findMany({ select: { id: true, status: true } }),
    );
    expect(after).toEqual([{ id, status: AppointmentStatus.scheduled }]);
  });

  it('two workers racing the same turn book once and both see the same appointment', async () => {
    await offer();
    const turnId = randomUUID();
    const [first, second] = await Promise.all([book(turnId), book(turnId)]);
    expect(first).toHaveProperty('agendamento');
    expect(second).toEqual(first);
    expect(await appointmentCount()).toBe(1);
  });

  it('a job retry with a new turn row, same version, books once (key is conversation + version)', async () => {
    await offer();
    const first = await book();
    expect(await book()).toEqual(first);
    expect(await appointmentCount()).toBe(1);
  });

  it('a message committed while the booking waits on the row lock blocks it (two connections)', async () => {
    const service = await db.withTenant(tenantId, (tx) => tx.service.findFirstOrThrow());
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let bumped: () => void = () => undefined;
    const bumpDone = new Promise<void>((resolve) => (bumped = resolve));
    // Connection 1: the inbound message bumps turn_version and holds the row until released.
    const inbound = db.withTenant(tenantId, async (tx) => {
      await tx.conversation.update({
        where: { id: base.conversationId },
        data: { turnVersion: { increment: 1 } },
      });
      bumped();
      await held;
    });
    await bumpDone;
    // Connection 2: the booking authorizes and writes in one transaction; it waits on the lock.
    const booking = bookAppointment(db, {
      tenantId,
      contactId: base.contactId,
      serviceId: service.id,
      startsAt: new Date(MONDAY_9),
      key: randomUUID(),
      createdBy: AppointmentCreator.ai,
      now: NEXT_TURN,
      turn: { conversationId: base.conversationId, version: 0 },
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    release();
    await inbound;
    expect(await booking).toEqual({ ok: false, error: AgendaError.turnChanged });
    expect(await appointmentCount()).toBe(0);
  });
});
