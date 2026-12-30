import { randomUUID } from 'node:crypto';
import { toLocalIso, type TitledInterval } from '@app/core';
import {
  AppointmentStatus,
  ChatRescheduleOutcome,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  createDb,
  undoChatReschedule,
  UndoResult,
  type CalendarResolver,
  type Tx,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotifyReason } from '../notify/reasons.ts';
import type { ChatDecider, Decision } from './decide.ts';
import { NOTHING, runChatReschedule } from './job.ts';

// H-265: nobody booked yet and the professional agreed a time in the chat: the visit is created.
// The model is a fake: no paid call. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const day = toLocalIso(new Date(Date.now() + 2 * DAY_MS), 'America/Sao_Paulo').slice(0, 10);
const at = (time: string) => new Date(`${day}T${time}:00-03:00`);
const NO: Decision = { agreed: false, appointmentId: null, date: null, time: null, attendee: null };
const YES: Decision = {
  agreed: true,
  appointmentId: null,
  date: day,
  time: '09:00',
  attendee: null,
};

let tenantId = '';
let conversationId = '';
let channelId = '';
let armedAt = new Date();
const ids = { contactId: '', professionalId: '', serviceId: '' };
const inTenant = <T>(work: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, work);

beforeEach(async () => {
  const slug = `h265-${randomUUID()}`;
  tenantId = (await db.client.tenant.create({ data: { name: 'Fictício', slug } })).id;
  await inTenant(async (tx) => {
    const contact = { tenantId, bsuid: 'BR.H265', name: 'Júlia Teste' };
    ids.contactId = (await tx.contact.create({ data: contact })).id;
    ids.professionalId = (
      await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } })
    ).id;
    ids.serviceId = await addService(tx, 'Atendimento');
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
    const conversation = { tenantId, channelId, contactId: ids.contactId };
    conversationId = (await tx.conversation.create({ data: conversation })).id;
  });
  await say(MessageAuthor.patient, 'Tem horário essa semana?');
  await say(MessageAuthor.human, 'Quinta às 9h?');
  await say(MessageAuthor.patient, 'Pode ser');
});

const addService = async (tx: Tx, name: string) =>
  (await tx.service.create({ data: { tenantId, name, durationMinutes: 40, priceCents: 25_000 } }))
    .id;

async function say(author: MessageAuthor, text: string) {
  const inbound = author === MessageAuthor.patient;
  const said = await inTenant((tx) =>
    tx.message.create({
      data: {
        tenantId,
        conversationId,
        channelId,
        author,
        text,
        type: MessageType.text,
        direction: inbound ? MessageDirection.inbound : MessageDirection.outbound,
        status: inbound ? MessageStatus.received : MessageStatus.sent,
        providerMessageId: `wamid.${randomUUID()}`,
      },
    }),
  );
  armedAt = said.createdAt;
}

function book(
  time: string,
  contactId = ids.contactId,
  status: AppointmentStatus = AppointmentStatus.scheduled,
) {
  const startsAt = at(time);
  const endsAt = new Date(startsAt.getTime() + 40 * MINUTE_MS);
  return inTenant((tx) =>
    tx.appointment.create({ data: { tenantId, ...ids, contactId, startsAt, endsAt, status } }),
  );
}

const fake = (decision: Decision) => vi.fn<ChatDecider>(() => Promise.resolve(decision));
const tell = vi.fn();
async function run(decide: ChatDecider, calendar?: CalendarResolver, flagged = false) {
  tell.mockClear();
  const target = { tenantId, conversationId, at: armedAt };
  return runChatReschedule(
    { db, decide, tell, calendar, health: () => () => Promise.resolve(flagged) },
    target,
  );
}
const live = () =>
  inTenant((tx) =>
    tx.appointment.findMany({
      where: { contactId: ids.contactId, status: AppointmentStatus.scheduled },
    }),
  );
const lastRow = () => inTenant((tx) => tx.chatReschedule.findFirstOrThrow());

/** A Google agenda with these events (their titles too). */
function google(events: TitledInterval[]) {
  const write = vi.fn(() => Promise.resolve());
  const provider = {
    freeBusy: () => Promise.resolve(events),
    eventTitles: () => Promise.resolve(events),
    insert: write,
    update: write,
    delete: write,
  };
  const link = { provider, calendarId: 'primary', onFailure: () => Promise.resolve() };
  return Object.assign(() => Promise.resolve(() => link), { write });
}
const event = (title: string, time: string): TitledInterval => ({
  id: 'evento1',
  title,
  color: null,
  start: at(time),
  end: new Date(at(time).getTime() + 40 * MINUTE_MS),
});

describe('a visit agreed in the chat with none booked (H-265)', () => {
  it('books it, tells the professional, and "Desfazer" takes it out for good', async () => {
    expect(await run(fake(YES))).toBe(ChatRescheduleOutcome.moved);
    expect(await live()).toMatchObject([
      { startsAt: at('09:00'), endsAt: at('09:40'), serviceId: ids.serviceId, createdBy: 'human' },
    ]);
    expect(tell).toHaveBeenCalledWith(expect.anything(), NotifyReason.chatBooked);
    const row = await lastRow();
    expect(row).toMatchObject({ fromAppointmentId: null, fromStartsAt: null });
    const undone = await undoChatReschedule(db, { tenantId, id: row.id, now: new Date() });
    expect(undone).toBe(UndoResult.undone);
    expect(await live()).toEqual([]);
    await say(MessageAuthor.human, 'até quinta às 9h');
    expect(await run(fake(YES))).toBe(NOTHING);
  });

  it('for someone else: their name goes to the visit and to Google (H-275)', async () => {
    await say(MessageAuthor.human, 'Qual o nome dele?');
    await say(MessageAuthor.patient, 'Pedro');
    const calendar = google([]);
    await run(fake({ ...YES, attendee: 'Pedro' }), calendar);
    expect(await live()).toMatchObject([{ contactId: ids.contactId, attendeeName: 'Pedro' }]);
    const summary = 'Atendimento — Pedro (marcado por Júlia Teste)';
    expect(calendar.write).toHaveBeenCalledWith(
      expect.objectContaining({ event: expect.objectContaining({ summary }) as unknown }),
    );
  });

  it.each([
    ['never written in the conversation', 'Marcos', false],
    ['the contact own name', 'Júlia', false],
    ['flagged as health information', 'Pedro', true],
  ])('a name %s is not stored, the visit is', async (_why, attendee, flagged) => {
    await say(MessageAuthor.patient, 'Aqui é a Júlia, é para o Pedro');
    await run(fake({ ...YES, attendee }), undefined, flagged);
    expect(await live()).toMatchObject([{ attendeeName: null }]);
  });

  it('nothing agreed, or no hour said: nothing is booked', async () => {
    expect(await run(fake(NO))).toBe(NOTHING);
    await inTenant((tx) => tx.message.updateMany({ data: { text: 'bom dia!' } }));
    const decide = fake(YES);
    expect(await run(decide)).toBe(NOTHING);
    expect(decide).not.toHaveBeenCalled();
    expect(await live()).toEqual([]);
  });

  it('a contact marked personal is never read', async () => {
    await inTenant((tx) => tx.contact.updateMany({ data: { personal: true } }));
    const decide = fake(YES);
    expect(await run(decide)).toBe(NOTHING);
    expect(decide).not.toHaveBeenCalled();
  });

  it('a time taken here or in Google books nothing and the professional is told', async () => {
    const calendar = google([event('Dentista', '08:30')]);
    expect(await run(fake(YES), calendar)).toBe(ChatRescheduleOutcome.failed);
    expect(tell).toHaveBeenCalledWith(expect.anything(), NotifyReason.chatBookFailed);
    await inTenant((tx) => tx.chatReschedule.deleteMany());
    const other = { tenantId, bsuid: 'BR.H265B', name: 'Outra Teste' };
    await book('08:30', (await inTenant((tx) => tx.contact.create({ data: other }))).id);
    expect(await run(fake(YES))).toBe(ChatRescheduleOutcome.failed);
    expect(await live()).toEqual([]);
  });

  it('a visit only in Google under the name is moved, never booked twice', async () => {
    const calendar = google([event('Júlia Teste', '14:00')]);
    const decide = fake({ ...YES, appointmentId: 'evento1' });
    expect(await run(decide, calendar)).toBe(ChatRescheduleOutcome.moved);
    expect(decide.mock.calls[0]?.[0].appointments).toMatchObject([{ startsAt: at('14:00') }]);
    expect((await live()).map((one) => one.startsAt)).toEqual([at('09:00')]);
    expect(await lastRow()).toMatchObject({ fromStartsAt: at('14:00') });
  });

  it('their own event under the name of who comes enters the agenda, no clash (H-301)', async () => {
    await say(MessageAuthor.patient, 'é para o Pedro');
    const calendar = google([event('Pedro', '09:00')]);
    expect(await run(fake({ ...YES, attendee: 'Pedro' }), calendar)).toBe(NOTHING);
    expect(await live()).toMatchObject([
      { startsAt: at('09:00'), attendeeName: 'Pedro', googleEventId: 'evento1' },
    ]);
    expect(tell).not.toHaveBeenCalled();
  });

  it('somebody this contact brought before is found by name, with no attendee said', async () => {
    const past = await book('07:00', ids.contactId, AppointmentStatus.completed);
    const before = new Date(Date.now() - DAY_MS);
    await inTenant((tx) =>
      tx.appointment.update({
        where: { id: past.id },
        data: { attendeeName: 'Pedro', updatedAt: before },
      }),
    );
    expect(await run(fake(NO), google([event('Pedro', '09:00')]))).toBe(NOTHING);
    expect(await live()).toMatchObject([{ startsAt: at('09:00'), attendeeName: 'Pedro' }]);
  });

  it('what was agreed before the visit was cancelled does not book it again', async () => {
    await book('09:00', ids.contactId, AppointmentStatus.cancelled);
    const decide = fake(YES);
    expect(await run(decide)).toBe(NOTHING);
    expect(decide).not.toHaveBeenCalled();
  });

  it('several services and a new patient: nothing is guessed', async () => {
    await inTenant((tx) => addService(tx, 'Avaliação'));
    expect(await run(fake(YES))).toBe(NOTHING);
    expect(await live()).toEqual([]);
  });
});
