import { randomUUID } from 'node:crypto';
import { AgendaToolName, ToolName } from '@app/agent';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createToolDb,
  masked,
  MONDAY_10,
  MONDAY_9,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// JOR-01 (H-124): receipts are internal; what the model reads stays byte for byte what it read
// before them. The snapshot was recorded on the code before the receipts existed.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

let base: ToolBase;
beforeEach(async () => {
  base = await toolTenant(db);
});

const call = (name: string, input: object = {}, options = {}) =>
  runTool(base, { name, input }, options);

const LATER = new Date('2027-01-01T12:10:00Z');

describe('tool outputs (what the model reads)', () => {
  it('a full booking journey reads as before', async () => {
    const trace: Record<string, unknown> = {};
    trace.offer = await call(
      AgendaToolName.availability,
      { servico: 'sessao', a_partir_de: '2027-01-01' },
      { now: OFFER_TIME },
    );
    trace.listEmpty = await call(AgendaToolName.list);
    trace.book = await call(AgendaToolName.book, {
      servico: 'Sessão',
      inicio: MONDAY_9,
      nome_paciente: PATIENT_NAME,
      confirmado: true,
    });
    const id = (trace.book as { agendamento: { id: string } }).agendamento.id;
    trace.list = await call(AgendaToolName.list);
    trace.confirm = await call(AgendaToolName.confirm, { agendamento: id }, { now: LATER });
    trace.move = await call(
      AgendaToolName.reschedule,
      { agendamento: id, novo_inicio: MONDAY_10, confirmado: true },
      { now: LATER },
    );
    const movedId = (trace.move as { agendamento: { id: string } }).agendamento.id;
    trace.cancel = await call(
      AgendaToolName.cancel,
      { agendamento: movedId, confirmado: true },
      { now: LATER },
    );
    trace.cancelMissing = await call(
      AgendaToolName.cancel,
      { agendamento: randomUUID(), confirmado: true },
      { now: LATER },
    );
    trace.confirmCancelled = await call(
      AgendaToolName.confirm,
      { agendamento: movedId },
      { now: LATER },
    );
    trace.packages = await call(ToolName.packages);
    trace.discounts = await call(ToolName.discounts);
    trace.waitlist = await call(AgendaToolName.waitlist, {
      servico: 'sessao',
      de: '2027-01-04',
      ate: '2027-01-08',
      confirmado: true,
    });
    expect(masked(trace)).toMatchSnapshot();
  });

  it('a stale turn, a refusal, a replay and a second slot read as before', async () => {
    await call(
      AgendaToolName.availability,
      { servico: 'sessao', a_partir_de: '2027-01-01' },
      { now: OFFER_TIME },
    );
    const booking = {
      servico: 'Sessão',
      inicio: MONDAY_9,
      nome_paciente: PATIENT_NAME,
      confirmado: true,
    };
    await db.withTenant(base.tenantId, (tx) =>
      tx.conversation.update({ where: { id: base.conversationId }, data: { turnVersion: 1 } }),
    );
    const stale = await call(AgendaToolName.book, booking);
    base = { ...base, turnVersion: 1 };
    const notConfirmed = await call(AgendaToolName.book, { ...booking, confirmado: false });
    const first = await call(AgendaToolName.book, booking);
    const replay = await call(AgendaToolName.book, booking);
    const secondSlot = await call(AgendaToolName.book, { ...booking, inicio: MONDAY_10 });
    expect(masked({ stale, notConfirmed, first, replay, secondSlot })).toMatchSnapshot();
  });
});
