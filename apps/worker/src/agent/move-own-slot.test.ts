import { FakeCalendar } from '@app/core';
import { AgendaToolName, HANDOFF_BEFORE_MOVE, ToolName } from '@app/agent';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createToolDb,
  MONDAY_9,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// H-292 (Bernardo, 29/12/2026): a client booked at 8:00 asked for 8:30 and heard it was taken, by
// their own visit; then 9:00 went to the professional over the 24 hours. Fictitious data.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const HALF_PAST = '2027-01-04T09:30:00-03:00';
/** Sunday 9h in Sao Paulo: 24 hours before the visit has just passed. */
const SUNDAY = new Date('2027-01-03T12:30:00Z');
const AFTER_SUNDAY = new Date('2027-01-03T12:35:00Z');
const POLICY = 'Avise com 24 horas.';
const DAY = { servico: 'sessao', a_partir_de: '2027-01-04', apenas_esse_dia: true };

interface Offered {
  opcoes: { inicio: string }[];
  ja_tem_agendamento?: string;
}

async function bookedAtNine(own: object = { rescheduleNoticeMinutes: 120 }) {
  const google = new FakeCalendar();
  const link = { provider: google, calendarId: 'ficticio', onFailure: () => Promise.resolve() };
  const base: ToolBase = {
    ...(await toolTenant(db)),
    calendar: () => Promise.resolve(() => link),
  };
  await db.client.tenant.update({
    where: { id: base.tenantId },
    data: { slotStartStepMinutes: 30, businessProfile: { cancellationPolicy: POLICY, ...own } },
  });
  await runTool(base, { name: AgendaToolName.availability, input: DAY }, { now: OFFER_TIME });
  const book = {
    servico: 'Sessão',
    inicio: MONDAY_9,
    nome_paciente: PATIENT_NAME,
    confirmado: true,
  };
  await runTool(base, { name: AgendaToolName.book, input: book });
  const { id } = await db.withTenant(base.tenantId, async (tx) => {
    const visit = await tx.appointment.findFirstOrThrow();
    // Past the 30 minutes to undo (H-268).
    return tx.appointment.update({ where: { id: visit.id }, data: { createdAt: OFFER_TIME } });
  });
  return { base, id };
}

const search = async (base: ToolBase, extra: object = {}) =>
  (await runTool(
    base,
    { name: AgendaToolName.availability, input: { ...DAY, ...extra } },
    { now: SUNDAY },
  )) as unknown as Offered;
const starts = ({ opcoes }: Offered) => opcoes.map((one) => one.inicio);

describe('moving a visit to a time it overlaps', () => {
  it('is offered with remarcando, and moves, with the visit also on Google', async () => {
    const { base, id } = await bookedAtNine();
    const found = await search(base, { remarcando: id });
    expect(starts(found)).toContain(HALF_PAST);
    expect(starts(found)).not.toContain(MONDAY_9);
    const input = { agendamento: id, novo_inicio: HALF_PAST, confirmado: true };
    const moved = await runTool(
      base,
      { name: AgendaToolName.reschedule, input },
      { now: AFTER_SUNDAY },
    );
    expect(moved).not.toHaveProperty('erro');
    const live = await db.withTenant(base.tenantId, (tx) =>
      tx.appointment.findMany({ where: { status: 'scheduled' }, select: { startsAt: true } }),
    );
    expect(live).toEqual([{ startsAt: new Date(HALF_PAST) }]);
  });

  it('without remarcando, says which visit is in the way', async () => {
    const { base, id } = await bookedAtNine();
    const found = await search(base);
    expect(starts(found)).not.toContain(HALF_PAST);
    expect(found.ja_tem_agendamento).toContain(id);
  });

  it("another client's visit is not freed", async () => {
    const { id } = await bookedAtNine();
    const { base } = await bookedAtNine();
    expect(starts(await search(base, { remarcando: id }))).not.toContain(HALF_PAST);
  });
});

describe('the notice to move a visit', () => {
  const handoff = (base: ToolBase, motivo: string) =>
    runTool(base, { name: ToolName.handoff, input: { motivo } }, { now: SUNDAY });
  const LATE = 'Quer remarcar com menos de 24 horas de antecedência';

  it('is its own in the listing', async () => {
    const { base } = await bookedAtNine();
    const list = await runTool(base, { name: AgendaToolName.list, input: {} }, { now: SUNDAY });
    expect(list.agendamentos).toMatchObject([
      { dentro_do_prazo_de_cancelamento: false, dentro_do_prazo_para_remarcar: true },
    ]);
  });

  it('refuses a handoff over a deadline that has not passed', async () => {
    const { base } = await bookedAtNine();
    expect(await handoff(base, LATE)).toEqual(HANDOFF_BEFORE_MOVE);
    expect(await handoff(base, 'Quer remarcar e nenhum dia serve')).toMatchObject({ ok: true });
  });

  it('follows the cancellation when the clinic gave none', async () => {
    const { base } = await bookedAtNine({});
    expect(await handoff(base, LATE)).toMatchObject({ ok: true });
  });
});
