import { AgendaToolName } from '@app/agent';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createToolDb, OFFER_TIME, runTool, toolTenant, type ToolBase } from './tool-fixture.ts';

// H-182 (live run of 09/12): the spread left out times of the day the person asked for.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);
const MONDAY = { servico: 'sessao', a_partir_de: '2027-01-04' };
const ALL_DAY = 6;
let base: ToolBase;

beforeAll(async () => {
  base = await toolTenant(db);
  // Monday 9h to 12h exists; the afternoon makes six free times a day, more than the six options.
  await db.withTenant(base.tenantId, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    await tx.availabilityRule.create({
      data: {
        tenantId: base.tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('14:00'),
        endTime: at('17:00'),
      },
    });
  });
});

const offer = (input: object) =>
  runTool(base, { name: AgendaToolName.availability, input }, { now: OFFER_TIME }) as Promise<{
    instrucao?: string;
    opcoes: unknown[];
  }>;

describe('consultar_horarios, a day with more times than the spread shows (H-182)', () => {
  it('tells the model to ask for that day alone', async () => {
    expect((await offer(MONDAY)).instrucao).toContain('apenas_esse_dia');
  });

  it('stays quiet once the whole day was asked for', async () => {
    const out = await offer({ ...MONDAY, apenas_esse_dia: true });
    expect(out).not.toHaveProperty('instrucao');
    expect(out.opcoes).toHaveLength(ALL_DAY);
  });
});
