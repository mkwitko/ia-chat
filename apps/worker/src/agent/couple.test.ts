import { AgendaToolName } from '@app/agent';
import { AppointmentStatus } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createToolDb,
  MONDAY_10,
  MONDAY_9,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// H-273: "quero marcar para mim e minha esposa": two consecutive slots, one appointment. The
// fixture clinic serves on Mondays, 9h to 12h, in 60-minute visits. Fictitious data, no model.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const MONDAY_11 = '2027-01-04T11:00:00-03:00';
const NOON = '2027-01-04T12:00:00-03:00';
const LATER = new Date('2027-01-01T12:10:00Z');
let base: ToolBase;
beforeEach(async () => {
  base = await toolTenant(db);
});

const consult = (forTwo: boolean, now = OFFER_TIME) =>
  runTool(
    base,
    {
      name: AgendaToolName.availability,
      input: {
        servico: 'sessao',
        a_partir_de: '2027-01-04',
        apenas_esse_dia: true,
        para_duas_pessoas: forTwo,
      },
    },
    { now },
  );
const book = (inicio: string, extra: object = {}) =>
  runTool(base, {
    name: AgendaToolName.book,
    input: { servico: 'Sessão', inicio, nome_paciente: PATIENT_NAME, confirmado: true, ...extra },
  });
const live = () =>
  db.withTenant(base.tenantId, (tx) =>
    tx.appointment.findMany({ where: { status: { not: AppointmentStatus.cancelled } } }),
  );
const startsOf = (output: Record<string, unknown>) =>
  (output.opcoes as { inicio: string }[]).map((one) => one.inicio);

describe('a visit for two people (H-273)', () => {
  it('offers only the starts with two slots in a row', async () => {
    expect(startsOf(await consult(false))).toEqual([MONDAY_9, MONDAY_10, MONDAY_11]);
    expect(startsOf(await consult(true))).toEqual([MONDAY_9, MONDAY_10]);
  });

  it('books both slots as one appointment, even when the call forgets to say it is for two', async () => {
    await consult(true);
    expect(await book(MONDAY_10)).toMatchObject({
      agendamento: { inicio: MONDAY_10, fim: NOON, pessoas: 2 },
    });
    const [row, ...others] = await live();
    expect(others).toEqual([]);
    expect(row).toMatchObject({ people: 2, endsAt: new Date(NOON) });
    expect(startsOf(await consult(false, LATER))).toEqual([MONDAY_9]);
  });

  it('books nothing when only one of the two slots is free', async () => {
    await consult(false);
    expect(await book(MONDAY_11, { para_duas_pessoas: true })).toHaveProperty('erro');
    expect(await live()).toEqual([]);
  });

  it('keeps both slots when the visit is moved', async () => {
    await consult(true);
    await book(MONDAY_9);
    const [row] = await live();
    await db.withTenant(base.tenantId, (tx) =>
      tx.availabilityRule.updateMany({ data: { endTime: new Date('1970-01-01T14:00:00Z') } }),
    );
    await consult(true, LATER);
    const moved = await runTool(
      base,
      {
        name: AgendaToolName.reschedule,
        input: { agendamento: row?.id, novo_inicio: NOON, confirmado: true },
      },
      { now: new Date('2027-01-01T12:15:00Z') },
    );
    expect(moved).toMatchObject({
      agendamento: { inicio: NOON, fim: '2027-01-04T14:00:00-03:00', pessoas: 2 },
    });
  });

  it('says why when no two slots in a row are free', async () => {
    await db.withTenant(base.tenantId, (tx) =>
      tx.availabilityRule.updateMany({ data: { endTime: new Date('1970-01-01T10:00:00Z') } }),
    );
    const output = await consult(true);
    expect(output.opcoes).toEqual([]);
    expect(output.instrucao).toContain('dois horários seguidos');
  });
});
