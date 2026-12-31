import { DRY_APPOINTMENT_ID, SCENARIOS } from '@app/agent';
import { dbUsageStore, markedStore } from '@app/ai';
import { isNationalHoliday } from '@app/core';
import { createDb } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  grantAi,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';
import { fakeGateway, type Step } from './fake-gateway.ts';
import { SCENARIOS_PATH, SIMULATOR_PATH, SIMULATOR_USAGE_PREFIX } from './simulator-routes.ts';

// H-129 (JOR-04): the fixed scenarios run turn by turn through the same endpoint; the effect
// tools are a rehearsal. A scripted fake model stands in for the provider: nothing is billed.

const steps: Step[] = [];
const store = markedStore(
  dbUsageStore(createDb(process.env.DATABASE_URL ?? '')),
  SIMULATOR_USAGE_PREFIX,
);
const fake = fakeGateway(steps, store);
const TIMEZONE = 'America/Sao_Paulo';
const MS_PER_DAY = 86_400_000;
const WEEK = [0, 1, 2, 3, 4, 5, 6];
let ctx: TestContext;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { simulatorGateway: fake.gateway });
});
afterAll(() => ctx.app.close());

/** The next day at 10:00 in the consultório's time zone; a national holiday has no hours (H-255). */
function nextOpenDayAt10(from = Date.now() + MS_PER_DAY): string {
  const day = new Date(from).toLocaleDateString('en-CA', { timeZone: TIMEZONE });
  const [year = 0, month = 0, date = 0] = day.split('-').map(Number);
  if (isNationalHoliday({ year, month, day: date })) return nextOpenDayAt10(from + MS_PER_DAY);
  return `${day}T10:00:00-03:00`;
}

async function newOwner() {
  const cookie = await signUpVerified(ctx);
  const tenantId = await createTenant(ctx, cookie);
  await grantAi(ctx, tenantId);
  await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { plan: 'agenda' } });
  await ctx.db.withTenant(tenantId, (tx) =>
    tx.service.create({
      data: { tenantId, name: 'Avaliação inicial', durationMinutes: 60, priceCents: 18_000 },
    }),
  );
  const rules = WEEK.map((weekday) => ({ weekday, start: '08:00', end: '18:00' }));
  await ctx.app.inject({
    method: 'PUT',
    url: '/api/availability',
    payload: { rules },
    headers: { cookie },
  });
  return { cookie, tenantId };
}

const counts = (tenantId: string) =>
  ctx.db.withTenant(tenantId, async (tx) => ({
    appointments: await tx.appointment.count(),
    conversations: await tx.conversation.count(),
    messages: await tx.message.count(),
    contacts: await tx.contact.count(),
  }));

interface Reply {
  text: string;
  action: string | null;
  sources: { kind: string; label: string }[];
}

/** Runs one scenario turn by turn, as the panel does; returns the last reply. */
async function run(cookie: string, turns: readonly (readonly string[])[]): Promise<Reply[]> {
  const chat: { role: string; text: string }[] = [];
  const replies: Reply[] = [];
  for (const turn of turns) {
    chat.push(...turn.map((text) => ({ role: 'patient', text })));
    const response = await ctx.app.inject({
      method: 'POST',
      url: SIMULATOR_PATH,
      payload: { messages: chat },
      headers: { cookie },
    });
    expect(response.statusCode).toBe(200);
    const reply = response.json<Reply>();
    replies.push(reply);
    chat.push({ role: 'assistant', text: reply.text });
  }
  return replies;
}

const scenario = (key: string) => SCENARIOS.find((one) => one.key === key)?.turns ?? [];

describe('simulator scenarios', () => {
  it('lists the seven fixed scenarios', async () => {
    const { cookie } = await newOwner();
    const response = await ctx.app.inject({
      method: 'GET',
      url: SCENARIOS_PATH,
      headers: { cookie },
    });
    const { scenarios } = response.json<{ scenarios: { key: string; turns: string[][] }[] }>();
    expect(scenarios).toHaveLength(7);
    expect(scenarios.every((one) => one.turns.length > 0)).toBe(true);
  });

  it('books as a rehearsal: shows what it would do and writes nothing', async () => {
    const { cookie, tenantId } = await newOwner();
    // Automatic mode: the dry tool answers as a real booking, so "agendado" passes the checks.
    await ctx.db.client.tenant.update({ where: { id: tenantId }, data: { autonomy: 'auto' } });
    const before = await counts(tenantId);
    const inicio = nextOpenDayAt10();
    steps.push(
      { text: 'A avaliação inicial custa R$ 180,00.' },
      {
        tool: 'consultar_horarios',
        input: { servico: 'Avaliação inicial', a_partir_de: inicio.slice(0, 10) },
      },
      { text: 'Tenho horários livres. Qual prefere?' },
      {
        tool: 'agendar',
        input: {
          servico: 'Avaliação inicial',
          inicio,
          nome_paciente: 'Ana Teste',
          confirmado: true,
        },
      },
      { text: 'Pronto, Ana! Ficou agendado.' },
    );
    const replies = await run(cookie, scenario('novo_paciente_preco'));
    const last = replies.at(-1);
    expect(last?.action).toMatch(/^agendar Avaliação inicial, /);
    expect(last?.sources.map((source) => source.label)).toContain(
      'Tentou agendar (ensaio: nada foi gravado)',
    );
    expect(replies.slice(0, -1).every((reply) => reply.action === null)).toBe(true);
    expect(await counts(tenantId)).toEqual(before);
  });

  it('refuses a booking the patient did not confirm, and proposes nothing', async () => {
    const { cookie } = await newOwner();
    steps.push(
      {
        tool: 'agendar',
        input: {
          servico: 'Avaliação inicial',
          inicio: nextOpenDayAt10(),
          nome_paciente: 'Ana Teste',
          confirmado: false,
        },
      },
      { text: 'Qual horário você prefere?' },
    );
    const [reply] = await run(cookie, [['quero marcar']]);
    expect(reply?.action).toBeNull();
  });

  it('reschedules the made-up appointment as a rehearsal, in approve mode too', async () => {
    const { cookie, tenantId } = await newOwner();
    const before = await counts(tenantId);
    steps.push(
      { tool: 'listar_agendamentos_do_paciente', input: {} },
      {
        tool: 'remarcar',
        input: {
          agendamento: DRY_APPOINTMENT_ID,
          novo_inicio: nextOpenDayAt10(),
          confirmado: true,
        },
      },
      { text: 'Já vou confirmar a troca com o profissional.' },
    );
    const [reply] = await run(cookie, [['pode remarcar minha consulta? confirmo']]);
    expect(reply?.action).toMatch(/^remarcar Avaliação inicial para /);
    expect(await counts(tenantId)).toEqual(before);
  });
});
