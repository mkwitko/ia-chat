import { AgendaToolName } from '@app/agent';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createToolDb, OFFER_TIME, runTool, toolTenant, type ToolBase } from './tool-fixture.ts';

// H-274: with "Juntar com os horários já marcados" on, the times beside a visit are offered first,
// after the time the person asked for. Mondays, here 9h to 18h; fictitious data, no model.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const JAN_4 = '2027-01-04';
const JAN_11 = '2027-01-11';
const HOUR = 3_600_000;
const FIRST = { oferecer_primeiro: true };
let base: ToolBase;

const visitAt = (day: string, hour: number) =>
  db.withTenant(base.tenantId, async (tx) => {
    const { tenantId } = base;
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.findFirstOrThrow();
    const other = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${day}.${String(hour)}` },
    });
    const startsAt = new Date(`${day}T${String(hour).padStart(2, '0')}:00:00-03:00`);
    await tx.appointment.create({
      data: {
        tenantId,
        professionalId: professional.id,
        serviceId: service.id,
        contactId: other.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR),
      },
    });
  });

beforeEach(async () => {
  base = await toolTenant(db);
  await db.withTenant(base.tenantId, (tx) =>
    tx.availabilityRule.updateMany({ data: { endTime: new Date('1970-01-01T18:00:00Z') } }),
  );
  await db.client.tenant.update({
    where: { id: base.tenantId },
    data: { offerNearVisits: true },
  });
});

interface Option {
  inicio: string;
  oferecer_primeiro?: boolean;
}
async function consult(input: object) {
  const output = await runTool(
    base,
    {
      name: AgendaToolName.availability,
      input: { servico: 'sessao', a_partir_de: JAN_4, ...input },
    },
    { now: OFFER_TIME },
  );
  return output as { opcoes: Option[]; instrucao?: string };
}
const hours = (options: readonly Option[]) => options.map((one) => one.inicio.slice(5, 13));
const first = (options: readonly Option[]) => options.filter((one) => one.oferecer_primeiro);

describe('times beside the visits booked (H-274)', () => {
  it('offers the times between two visits first, the others as a fallback', async () => {
    await visitAt(JAN_4, 13);
    await visitAt(JAN_4, 17);
    const { opcoes, instrucao } = await consult({ apenas_esse_dia: true, periodo: 'tarde' });
    expect(hours(first(opcoes))).toEqual(['01-04T14', '01-04T16']);
    expect(hours(opcoes)).toContain('01-04T12');
    expect(instrucao).toContain('oferecer_primeiro');
  });

  it('with no day asked, shows only times beside a visit', async () => {
    await visitAt(JAN_11, 14);
    const { opcoes, instrucao } = await consult({});
    expect(hours(opcoes)).toEqual(['01-11T13', '01-11T15']);
    expect(instrucao).toContain('turno');
  });

  it('gives the time asked for when it is free, else the times beside a visit', async () => {
    await visitAt(JAN_4, 13);
    const asked = { apenas_esse_dia: true };
    const free = await consult({ ...asked, horario_pedido: '16:00' });
    expect(free.opcoes).toContainEqual(expect.objectContaining({ horario_pedido: true }));
    expect(hours(free.opcoes)).toContain('01-04T16');
    const taken = await consult({ ...asked, horario_pedido: '13:00' });
    expect(taken.opcoes).not.toContainEqual(expect.objectContaining({ horario_pedido: true }));
    expect(hours(first(taken.opcoes))).toEqual(['01-04T12', '01-04T14']);
  });

  it('keeps to the turn the person prefers, and widens it when that part is full', async () => {
    await visitAt(JAN_4, 9);
    const early = await consult({ apenas_esse_dia: true, periodo: 'comeco_da_tarde' });
    expect(hours(early.opcoes)).toEqual(['01-04T12', '01-04T13', '01-04T14']);
    const morning = await consult({ apenas_esse_dia: true, periodo: 'comeco_da_manha' });
    expect(hours(morning.opcoes)).toEqual(['01-04T10', '01-04T11']);
  });

  it('offers as before when nobody is booked anywhere, or the setting is off', async () => {
    const empty = await consult({ apenas_esse_dia: true });
    expect(empty.opcoes.length).toBeGreaterThan(1);
    expect(empty.instrucao).toBeUndefined();
    await visitAt(JAN_4, 13);
    await db.client.tenant.update({
      where: { id: base.tenantId },
      data: { offerNearVisits: false },
    });
    const { opcoes } = await consult({ apenas_esse_dia: true });
    expect(opcoes).not.toContainEqual(expect.objectContaining(FIRST));
  });
});
