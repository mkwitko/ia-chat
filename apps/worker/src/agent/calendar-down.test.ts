import { randomUUID } from 'node:crypto';
import { HANDED_OVER } from '@app/agent';
import { FakeCalendar, FakeFailure } from '@app/core';
import { createDb, Plan, ToolOutcome } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { conversationTools, type ToolContext } from './tools.ts';

// H-175: with Google down the assistant must not book and must not offer times: it hands the
// patient over (A-13). The tool call is recorded, so the self-diagnosis can see the outage.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const OFFER_TIME = new Date('2027-01-01T12:00:00Z');
const NEXT_TURN = new Date('2027-01-01T12:05:00Z');
const MONDAY_9 = '2027-01-04T09:00:00-03:00';
const PATIENT_NAME = 'Paciente Fictício';
const CALENDAR_DOWN = 'agenda_externa_indisponivel';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let base: Omit<ToolContext, 'now' | 'turnId' | 'effects'>;
let tenantId = '';
let google = new FakeCalendar();

beforeEach(async () => {
  google = new FakeCalendar();
  const tenant = await db.client.tenant.create({
    data: { name: 'Agenda fora (fictício)', slug: `cd-${randomUUID()}`, plan: Plan.agenda },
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
      timezone: 'America/Sao_Paulo',
      turnVersion: 0,
      health: () => Promise.resolve(false),
    };
  });
});

type Execute = (input: object, options: object) => Promise<unknown>;

function turn(now: Date) {
  const effects = { handoff: false };
  const link = { provider: google, calendarId: 'c', onFailure: () => Promise.resolve() };
  const calendar = () => Promise.resolve(() => link);
  const tools = conversationTools(
    { ...base, now, turnId: randomUUID(), effects, calendar },
    { plan: Plan.agenda },
  );
  const run = async (name: string, input: object) =>
    (await (tools[name]?.execute as Execute)(input, {
      toolCallId: 'call',
      messages: [],
      context: {},
    })) as Record<string, unknown>;
  return { run, effects };
}

const offerInput = { servico: 'sessao', a_partir_de: '2027-01-01' };
const bookInput = {
  servico: 'Sessão',
  inicio: MONDAY_9,
  nome_paciente: PATIENT_NAME,
  confirmado: true,
};
const bookings = () => db.withTenant(tenantId, (tx) => tx.appointment.count());
const recorded = () =>
  db.withTenant(tenantId, (tx) =>
    tx.toolCall.findMany({ select: { tool: true, outcome: true, errorCode: true } }),
  );

describe('Google Calendar down', () => {
  it('offers no time when Google is down (not just when the token is revoked)', async () => {
    google.failWith = FakeFailure.down;
    const { run, effects } = turn(OFFER_TIME);
    expect(await run(AgendaToolName.availability, offerInput)).toEqual({
      erro: CALENDAR_DOWN,
      efeito: HANDED_OVER,
    });
    expect(effects.handoff).toBe(true);
    expect(await recorded()).toEqual([
      { tool: AgendaToolName.availability, outcome: ToolOutcome.refused, errorCode: CALENDAR_DOWN },
    ]);
  });

  it('does not book when Google goes down after the offer, and hands the patient over', async () => {
    await turn(OFFER_TIME).run(AgendaToolName.availability, offerInput);
    google.failWith = FakeFailure.down;
    const { run, effects } = turn(NEXT_TURN);
    const out = await run(AgendaToolName.book, bookInput);
    expect(out).toMatchObject({ erro: CALENDAR_DOWN, efeito: HANDED_OVER });
    expect(out).not.toHaveProperty('agendamento');
    expect(effects.handoff).toBe(true);
    expect(await bookings()).toBe(0);
    expect(google.events.size).toBe(0);
  });
});
