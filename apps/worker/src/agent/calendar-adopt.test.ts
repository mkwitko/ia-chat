import { randomUUID } from 'node:crypto';
import { FakeCalendar } from '@app/core';
import {
  createDb,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  Plan,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { serviceFor } from './calendar-adopt.ts';
import { conversationTools, type ToolContext } from './tools.ts';

// H-230: the client's future event in the professional's Google Calendar becomes her appointment
// when the list finds nothing in the system; someone else's event never does.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const OFFER_TIME = new Date('2027-01-01T12:00:00Z');
const PATIENT_NAME = 'Paciente Fictício';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let base: Omit<ToolContext, 'now' | 'turnId' | 'effects'>;
let tenantId = '';
let google = new FakeCalendar();

beforeEach(async () => {
  google = new FakeCalendar();
  const tenant = await db.client.tenant.create({
    data: { name: 'Adoção Google (fictício)', slug: `ad-${randomUUID()}`, plan: Plan.agenda },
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

const HOUR_MS = 3_600_000;
const event = (title: string, startsAt: Date) => ({
  id: `ev-${randomUUID()}`,
  title,
  color: null,
  start: startsAt,
  end: new Date(startsAt.getTime() + HOUR_MS),
});
const TOMORROW_13 = new Date('2027-01-02T16:00:00Z');
const rows = () =>
  db.withTenant(tenantId, (tx) =>
    tx.appointment.findMany({ select: { googleEventId: true, startsAt: true, contactId: true } }),
  );

const professionalWrites = () =>
  db.withTenant(tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: base.conversationId },
    });
    await tx.message.create({
      data: {
        tenantId,
        channelId,
        conversationId: base.conversationId,
        direction: MessageDirection.outbound,
        author: MessageAuthor.human,
        type: MessageType.text,
        text: 'Combinado',
        status: MessageStatus.sent,
      },
    });
  });

describe('Google events adopted by the list (H-230)', () => {
  it('neither adopts nor tells the time to someone the professional never dealt with (H-239)', async () => {
    google.titled = [event('paciente 13h', TOMORROW_13)];
    const out = await turn(OFFER_TIME).run(AgendaToolName.list, {});
    expect(out.agendamentos).toEqual([]);
    expect(out).not.toHaveProperty('na_agenda_do_profissional');
    expect(await rows()).toEqual([]);
  });

  it('adopts her future event and lists it as her appointment', async () => {
    await professionalWrites();
    const hers = event('paciente 13h', TOMORROW_13);
    google.titled = [hers, event('Outra Pessoa', TOMORROW_13)];
    const out = await turn(OFFER_TIME).run(AgendaToolName.list, {});
    expect(out.agendamentos).toHaveLength(1);
    expect(out).not.toHaveProperty('na_agenda_do_profissional');
    expect(await rows()).toEqual([
      { googleEventId: hers.id, startsAt: TOMORROW_13, contactId: base.contactId },
    ]);
  });

  it('adopts nothing for a past event or one that names someone else', async () => {
    await professionalWrites();
    google.titled = [event('Paciente', new Date(OFFER_TIME.getTime() - HOUR_MS))];
    google.titled.push(event('Outra Pessoa', TOMORROW_13));
    const out = await turn(OFFER_TIME).run(AgendaToolName.list, {});
    expect(out.agendamentos).toEqual([]);
    expect(await rows()).toEqual([]);
  });
});

describe('serviceFor', () => {
  const at13 = { eventId: 'e', professionalId: 'p', start: TOMORROW_13 };
  const anHour = { ...at13, end: new Date(TOMORROW_13.getTime() + HOUR_MS) };
  it('takes the one service of the event length, else the only service, else none', () => {
    const two = [
      { id: 'a', durationMinutes: 60 },
      { id: 'b', durationMinutes: 30 },
    ];
    expect(serviceFor(two, anHour)).toBe('a');
    expect(serviceFor([{ id: 'b', durationMinutes: 30 }], anHour)).toBe('b');
    expect(serviceFor([...two, { id: 'c', durationMinutes: 60 }], anHour)).toBeUndefined();
  });
});
