import { randomUUID } from 'node:crypto';
import { createDb, DayPeriod, Plan } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { loadAgentInput } from './context.ts';
import { conversationTools } from './tools.ts';

// H-80 with the database and no model: the client's preferences rank the free slots the agenda
// found, and reach the agent's state without the private note. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

// Fri 2027-01-01 09:00 in Sao Paulo; Mondays 09:00-12:00 and 14:00-17:00 are open.
const NOW = new Date('2027-01-01T12:00:00Z');
const MONDAY = 1;
const NOTE = 'anotacao-privada-do-dono';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let scope = { tenantId: '', contactId: '', conversationId: '' };

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Preferências (fictício)', slug: `pref-${randomUUID()}`, plan: Plan.agenda },
  });
  const tenantId = tenant.id;
  scope = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    for (const [start, end] of [
      ['09:00', '12:00'],
      ['14:00', '17:00'],
    ] as const) {
      await tx.availabilityRule.create({
        data: {
          tenantId,
          professionalId: professional.id,
          weekday: MONDAY,
          startTime: at(start),
          endTime: at(end),
        },
      });
    }
    await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, notes: NOTE },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return { tenantId, contactId: contact.id, conversationId: conversation.id };
  });
});

const prefer = (data: { preferredPeriod?: DayPeriod; callName?: string }) =>
  db.withTenant(scope.tenantId, (tx) =>
    tx.contact.update({ where: { id: scope.contactId }, data }),
  );

interface Option {
  inicio: string;
  preferido?: boolean;
}
type Execute = (input: object, options: object) => Promise<{ opcoes: Option[] }>;

async function offer(periodo?: string, extra: object = {}): Promise<Option[]> {
  const context = {
    ...scope,
    db,
    timezone: 'America/Sao_Paulo',
    turnVersion: 0,
    health: () => Promise.resolve(false),
    now: NOW,
    turnId: randomUUID(),
    effects: { handoff: false },
  };
  const tools = conversationTools(context, { plan: Plan.agenda });
  const execute = tools[AgendaToolName.availability]?.execute as Execute;
  const input = {
    servico: 'Sessão',
    a_partir_de: '2027-01-01',
    ...(periodo ? { periodo } : {}),
    ...extra,
  };
  return (await execute(input, { toolCallId: 'c', messages: [], context: {} })).opcoes;
}

const hourOf = (option: Option) => Number(option.inicio.slice(11, 13));

describe('availability ranked by the client preference (H-80)', () => {
  it('without a preference: the plain spread, no flag', async () => {
    const options = await offer();
    expect(options).toHaveLength(6);
    expect(options.some((option) => 'preferido' in option)).toBe(false);
  });

  it('prefers the afternoon: every option is in the afternoon and flagged', async () => {
    await prefer({ preferredPeriod: DayPeriod.afternoon });
    const options = await offer();
    expect(options).toHaveLength(6);
    expect(options.every((option) => option.preferido === true && hourOf(option) >= 14)).toBe(true);
  });

  it('a period the client asks for now wins over the saved one', async () => {
    await prefer({ preferredPeriod: DayPeriod.afternoon });
    const options = await offer('manha');
    expect(options.every((option) => hourOf(option) < 12)).toBe(true);
    expect(options.some((option) => 'preferido' in option)).toBe(false);
  });
});

// H-91 (lab, piloto-pacote): the spread showed one time per day, and the model said the day had
// nothing later. One day only: every free time of that day, up to the limit.
it('apenas_esse_dia: only that day, its afternoon times all there', async () => {
  const options = await offer('tarde', { a_partir_de: '2027-01-04', apenas_esse_dia: true });
  expect(options.map((option) => option.inicio.slice(0, 13))).toEqual([
    '2027-01-04T14',
    '2027-01-04T15',
    '2027-01-04T16',
  ]);
});

// H-119 (lab horario-inexistente): "domingo 7h?" ended with no option; the next days come back.
it('apenas_esse_dia on a day with nothing free: the next free days instead', async () => {
  const options = await offer('manha', { a_partir_de: '2027-01-03', apenas_esse_dia: true });
  expect(options.length).toBeGreaterThan(0);
  expect(options.every((option) => option.inicio.startsWith('2027-01-'))).toBe(true);
  expect(options[0]?.inicio.slice(0, 13)).toBe('2027-01-04T09');
});

it('the agent state carries how to call the client, never the private note', async () => {
  await prefer({ callName: 'Zé', preferredPeriod: DayPeriod.evening });
  const input = await db.withTenant(scope.tenantId, (tx) =>
    loadAgentInput(tx, scope.conversationId, NOW),
  );
  expect(input.state.preferences).toEqual({ callName: 'Zé', period: 'evening', weekdays: [] });
  expect(JSON.stringify(input)).not.toContain(NOTE);
});
