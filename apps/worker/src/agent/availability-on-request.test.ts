import { AgendaToolName } from '@app/agent';
import { closedOn } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createToolDb, OFFER_TIME, runTool, toolTenant, type ToolBase } from './tool-fixture.ts';

// Spec 05: a day the professional arranges case by case is never offered as a slot.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);
const MONDAY = { servico: 'sessao', a_partir_de: '2027-01-04', apenas_esse_dia: true };
const MONDAY_WEEKDAY = 1;
let base: ToolBase;

beforeAll(async () => {
  base = await toolTenant(db);
  await db.withTenant(base.tenantId, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    const mine = { tenantId: base.tenantId, professionalId: professional.id };
    for (const weekday of [MONDAY_WEEKDAY, 2]) {
      await tx.availabilityRule.create({
        data: { ...mine, weekday, startTime: at('14:00'), endTime: at('17:00') },
      });
    }
    await tx.availabilityException.create({
      data: { ...mine, kind: 'on_request', weekday: MONDAY_WEEKDAY },
    });
  });
});

const offer = (input: object) =>
  runTool(base, { name: AgendaToolName.availability, input }, { now: OFFER_TIME }) as Promise<{
    instrucao?: string;
    opcoes: { inicio?: string }[];
  }>;

describe('consultar_horarios, a day on request', () => {
  it('offers no Monday slot, says the professional arranges it and shows other days', async () => {
    const out = await offer(MONDAY);
    expect(out.instrucao).toContain('combina esse dia');
    expect(out.opcoes.length).toBeGreaterThan(0);
    expect(JSON.stringify(out.opcoes)).not.toContain('2027-01-04');
  });

  it('H-255: a national holiday is one too, until the professional gives it hours', async () => {
    const independence = { ...MONDAY, a_partir_de: '2027-09-07' };
    const now = new Date('2027-09-01T12:00:00Z');
    const ask = () =>
      runTool(base, { name: AgendaToolName.availability, input: independence }, { now }) as Promise<
        Awaited<ReturnType<typeof offer>>
      >;
    const closed = await ask();
    expect(closed.instrucao).toContain('combina esse dia');
    expect(JSON.stringify(closed.opcoes)).not.toContain('2027-09-07');
    await db.withTenant(base.tenantId, async (tx) => {
      const date = { date: { year: 2027, month: 9, day: 7 }, timezone: 'America/Sao_Paulo' };
      expect(await closedOn(tx, date)).toBe(true);
      const { id: professionalId } = await tx.professional.findFirstOrThrow();
      await tx.availabilityException.create({
        data: {
          tenantId: base.tenantId,
          professionalId,
          kind: 'hours',
          onDate: new Date('2027-09-07'),
          startTime: at('09:00'),
          endTime: at('12:00'),
        },
      });
      expect(await closedOn(tx, date)).toBe(false);
    });
    expect(JSON.stringify((await ask()).opcoes)).toContain('2027-09-07');
  });
});
