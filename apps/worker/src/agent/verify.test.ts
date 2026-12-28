import { randomUUID } from 'node:crypto';
import { AgendaToolName, HANDED_OVER, NOT_PERSISTED, ReceiptKind } from '@app/agent';
import {
  AppointmentStatus,
  CalendarSyncState,
  JourneyEventKind,
  type AppointmentView,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createToolDb,
  MONDAY_9,
  NEXT_TURN,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';
import { ACTION_NOT_PERSISTED, keyUsed, settle } from './verify.ts';

// JOR-01 (H-124): the row is read back after the commit; a write it does not show is never said
// as done, is recorded for the operator and hands the conversation over.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

let base: ToolBase;
let booked: AppointmentView;

beforeEach(async () => {
  base = await toolTenant(db);
  const call = (name: string, input: object, now = NEXT_TURN) =>
    runTool(base, { name, input }, { now });
  await call(
    AgendaToolName.availability,
    { servico: 'sessao', a_partir_de: '2027-01-01' },
    OFFER_TIME,
  );
  await call(AgendaToolName.book, {
    servico: 'Sessão',
    inicio: MONDAY_9,
    nome_paciente: PATIENT_NAME,
    confirmado: true,
  });
  const row = await db.withTenant(base.tenantId, (tx) =>
    tx.appointment.findFirstOrThrow({ include: { service: true, professional: true } }),
  );
  booked = {
    id: row.id,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    serviceName: row.service.name,
    professionalName: row.professional.name,
    status: row.status,
    calendarSync: CalendarSyncState.none,
    people: 1,
  };
});

const scope = () => ({
  ...base,
  turnId: randomUUID(),
  now: new Date(),
  effects: { handoff: false },
});

const opsEvents = () =>
  db.client.opsEvent.findMany({ where: { tenantId: base.tenantId, event: ACTION_NOT_PERSISTED } });

describe('settle (post-commit read-back)', () => {
  it('a row that shows the write is created', async () => {
    const run = scope();
    const { receipt } = await settle(
      run,
      { ok: true, value: booked },
      { tool: AgendaToolName.book },
    );
    expect(receipt.kind).toBe(ReceiptKind.created);
    expect(run.effects.handoff).toBe(false);
    expect(await opsEvents()).toEqual([]);
  });

  it('a row that differs is not_persisted: handoff, operator event, nothing said as done', async () => {
    await db.withTenant(base.tenantId, (tx) =>
      tx.appointment.update({
        where: { id: booked.id },
        data: { status: AppointmentStatus.cancelled },
      }),
    );
    const run = scope();
    const { receipt, output } = await settle(
      run,
      { ok: true, value: booked },
      { tool: AgendaToolName.book },
    );
    expect(receipt).toEqual({ kind: ReceiptKind.rejected, reason: NOT_PERSISTED });
    expect(output).toEqual({ erro: NOT_PERSISTED, efeito: HANDED_OVER });
    expect(run.effects.handoff).toBe(true);
    const [event] = await opsEvents();
    expect(event).toMatchObject({ code: AgendaToolName.book, turnId: run.turnId });
    // JOR-02: a booking that did not stick still started one.
    const journey = await db.withTenant(base.tenantId, (tx) => tx.journeyEvent.findMany());
    expect(journey.map((e) => e.kind)).toContain(JourneyEventKind.booking_started);
  });

  it('a row that is gone is not_persisted', async () => {
    const missing = { ...booked, id: randomUUID() };
    const { receipt } = await settle(
      scope(),
      { ok: true, value: missing },
      { tool: AgendaToolName.book },
    );
    expect(receipt).toEqual({ kind: ReceiptKind.rejected, reason: NOT_PERSISTED });
  });

  it('keyUsed sees the idempotency key of a booking already made', async () => {
    const row = await db.withTenant(base.tenantId, (tx) =>
      tx.appointment.findUniqueOrThrow({ where: { id: booked.id } }),
    );
    expect(await keyUsed(base, row.idempotencyKey ?? '')).toBe(true);
    expect(await keyUsed(base, randomUUID())).toBe(false);
  });
});
