import { randomUUID } from 'node:crypto';
import {
  AppointmentCreator,
  AppointmentStatus,
  ContactOrigin,
  JourneyEventKind,
  JourneySource,
  JourneyStage,
  KnowledgeSource,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  ScheduledMessageKind,
  ScheduledMessageState,
  type Tx,
} from '../index.ts';

// JOR-06: one fictitious January 2027 (America/Sao_Paulo) with hand-countable rows. NOW is Friday
// 15/01 at noon local. Expected numbers are written in insights.test.ts from this list.

export const NOW = new Date('2027-01-15T15:00:00Z');
export const JANUARY = {
  start: new Date('2027-01-01T03:00:00Z'),
  end: new Date('2027-02-01T03:00:00Z'),
};
export const TIMEZONE = 'America/Sao_Paulo';
const HOUR = 3_600_000;
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);
const utc = (text: string) => new Date(`2027-${text}:00Z`);
/** "12-…" is December 2026, the month before; anything else is 2027. */
const when = (text: string) => (text.startsWith('12') ? new Date(`2026-${text}:00Z`) : utc(text));
const MONDAY = 1;
const FRIDAY = 5;

interface Ids {
  tenantId: string;
  professionalId: string;
  sessao: string;
  avaliacao: string;
  contacts: string[];
  conversations: string[];
  channelId: string;
}

async function base(tx: Tx, tenantId: string): Promise<Ids> {
  const professional = await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } });
  for (let weekday = MONDAY; weekday <= FRIDAY; weekday += 1)
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
  const service = (name: string, durationMinutes: number) =>
    tx.service.create({ data: { tenantId, name, durationMinutes, priceCents: 15_000 } });
  const sessao = await service('Sessão', 60);
  const avaliacao = await service('Avaliação', 30);
  const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
  const contacts: string[] = [];
  const conversations: string[] = [];
  for (let index = 1; index <= 6; index += 1) {
    const origin = index === 1 ? ContactOrigin.referral : ContactOrigin.whatsapp_direct;
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: `Paciente ${String(index)}`, origin },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    contacts.push(contact.id);
    conversations.push(conversation.id);
  }
  return {
    tenantId,
    professionalId: professional.id,
    sessao: sessao.id,
    avaliacao: avaliacao.id,
    contacts,
    conversations,
    channelId: channel.id,
  };
}

const K = JourneyEventKind;
/** [contact index (1-based), kind, day-time, service] */
const EVENTS: [number, JourneyEventKind, string, 'sessao' | 'avaliacao' | null][] = [
  ...[1, 2, 3, 4, 5, 6].map((c): [number, JourneyEventKind, string, null] => [
    c,
    K.patient_message,
    '01-04T12:00',
    null,
  ]),
  [1, K.price_asked, '01-05T12:00', null],
  [2, K.price_asked, '01-05T12:00', null],
  [3, K.price_asked, '01-05T12:00', null],
  ...[1, 2, 3, 4].map((c): [number, JourneyEventKind, string, 'sessao'] => [
    c,
    K.slots_offered,
    '01-06T12:00',
    'sessao',
  ]),
  [5, K.slots_offered, '01-06T12:00', 'avaliacao'],
  [1, K.booked, '01-06T13:00', 'sessao'],
  [4, K.booked, '01-07T13:00', 'sessao'],
  [1, K.attended, '01-11T14:00', 'sessao'],
  // December: outside the period.
  [6, K.price_asked, '12-20T12:00', null],
];

/** [contact index, stage, at]: c2 stopped at interest, c3 and c5 at slots, c6 is still talking. */
const STAGES: [number, JourneyStage, string][] = [
  [1, JourneyStage.attended, '01-11T14:00'],
  [2, JourneyStage.interest, '01-05T12:00'],
  [3, JourneyStage.slots_offered, '01-06T12:00'],
  [4, JourneyStage.booked, '01-07T13:00'],
  [5, JourneyStage.slots_offered, '01-06T12:00'],
  [6, JourneyStage.new_contact, '01-15T14:00'],
];

async function journey(tx: Tx, ids: Ids) {
  for (const [c, kind, moment, service] of EVENTS)
    await tx.journeyEvent.create({
      data: {
        tenantId: ids.tenantId,
        contactId: ids.contacts[c - 1] ?? '',
        conversationId: ids.conversations[c - 1] ?? null,
        kind,
        source: JourneySource.patient,
        serviceId: service ? ids[service] : null,
        createdAt: when(moment),
      },
    });
  for (const [c, journeyStage, moment] of STAGES)
    await tx.conversation.update({
      where: { id: ids.conversations[c - 1] ?? '' },
      data: { journeyStage, journeyStageAt: utc(moment) },
    });
}

interface Booking {
  key: string;
  contact: number;
  createdAt: string;
  startsAt: string;
  createdBy?: AppointmentCreator;
  status?: AppointmentStatus;
  from?: string;
}

const A = AppointmentStatus;
const { ai, link } = AppointmentCreator;
/** Times in UTC; local is 3 h earlier. 16/01 is a Saturday, 17/01 a Sunday. */
const BOOKINGS: Booking[] = [
  {
    key: 'old6',
    contact: 6,
    createdAt: '12-01T12:00',
    startsAt: '12-05T13:00',
    status: A.completed,
  },
  {
    key: 'ap1',
    contact: 1,
    createdAt: '01-06T13:00',
    startsAt: '01-11T13:00',
    status: A.completed,
    createdBy: ai,
  },
  // First visit and booked 9 days ahead.
  { key: 'ap2', contact: 4, createdAt: '01-07T13:00', startsAt: '01-16T14:00' },
  {
    key: 'ap3',
    contact: 5,
    createdAt: '01-08T13:00',
    startsAt: '01-12T19:00',
    status: A.no_show,
    createdBy: link,
  },
  // Earlier no-show; its reminder was answered.
  { key: 'ap4', contact: 5, createdAt: '01-14T13:00', startsAt: '01-16T19:00' },
  // Moved twice.
  {
    key: 'ap5a',
    contact: 1,
    createdAt: '01-02T13:00',
    startsAt: '01-20T13:00',
    status: A.cancelled,
  },
  {
    key: 'ap5b',
    contact: 1,
    createdAt: '01-03T13:00',
    startsAt: '01-21T13:00',
    status: A.cancelled,
    from: 'ap5a',
  },
  { key: 'ap5c', contact: 1, createdAt: '01-14T13:00', startsAt: '01-17T13:00', from: 'ap5b' },
  // Its reminder got no reply.
  { key: 'ap6', contact: 6, createdAt: '01-15T10:00', startsAt: '01-16T12:00' },
  // Confirmed: never on the call list, even with risk signals.
  {
    key: 'ap7',
    contact: 2,
    createdAt: '12-20T13:00',
    startsAt: '01-16T17:00',
    status: A.confirmed,
  },
];

async function agenda(tx: Tx, ids: Ids): Promise<Map<string, string>> {
  const made = new Map<string, string>();
  for (const one of BOOKINGS) {
    const startsAt = when(one.startsAt);
    const created = await tx.appointment.create({
      data: {
        tenantId: ids.tenantId,
        professionalId: ids.professionalId,
        serviceId: ids.sessao,
        contactId: ids.contacts[one.contact - 1] ?? '',
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR),
        createdAt: when(one.createdAt),
        status: one.status ?? A.scheduled,
        createdBy: one.createdBy ?? AppointmentCreator.human,
        rescheduledFromId: one.from ? (made.get(one.from) ?? null) : null,
      },
    });
    made.set(one.key, created.id);
  }
  return made;
}

async function message(tx: Tx, ids: Ids, { contact, sent }: { contact: number; sent: string }) {
  const conversationId = ids.conversations[contact - 1] ?? '';
  await tx.message.create({
    data: {
      tenantId: ids.tenantId,
      conversationId,
      channelId: ids.channelId,
      direction: MessageDirection.inbound,
      author: MessageAuthor.patient,
      type: MessageType.text,
      status: MessageStatus.received,
      createdAt: utc(sent),
    },
  });
  await tx.conversation.update({
    where: { id: conversationId },
    data: { pendingSince: utc(sent) },
  });
}

const REMINDED: readonly (readonly [string, number])[] = [
  ['ap4', 5],
  ['ap6', 6],
];

async function talk(tx: Tx, ids: Ids, bookings: Map<string, string>) {
  // c3 waits for 5 h; c5 wrote 1 h ago (not waiting long), answering ap4's reminder.
  await message(tx, ids, { contact: 3, sent: '01-15T10:00' });
  await message(tx, ids, { contact: 5, sent: '01-15T14:00' });
  for (const [key, contact] of REMINDED)
    await tx.scheduledMessage.create({
      data: {
        tenantId: ids.tenantId,
        contactId: ids.contacts[contact - 1] ?? '',
        appointmentId: bookings.get(key) ?? null,
        kind: ScheduledMessageKind.reminder,
        state: ScheduledMessageState.sent,
        sendAt: utc('01-15T13:00'),
      },
    });
  const question = (createdAt: string, answered: boolean) =>
    tx.knowledgeItem.create({
      data: {
        tenantId: ids.tenantId,
        question: 'Tem estacionamento?',
        source: KnowledgeSource.unanswered,
        answer: answered ? 'Sim, na rua.' : null,
        active: answered,
        createdAt: when(createdAt),
      },
    });
  await question('01-05T12:00', false);
  await question('01-06T12:00', false);
  await question('01-07T12:00', true);
  await question('12-10T12:00', false);
}

/** The whole fictitious month for one tenant; returns the booking ids by key. */
export async function seedInsights(tx: Tx, tenantId: string): Promise<Map<string, string>> {
  const ids = await base(tx, tenantId);
  await journey(tx, ids);
  const bookings = await agenda(tx, ids);
  await talk(tx, ids, bookings);
  return bookings;
}
