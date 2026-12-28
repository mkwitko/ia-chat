import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind } from '@app/channels';
import { toLocalIso } from '@app/core';
import {
  AppointmentStatus,
  ChatRescheduleOutcome,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  createDb,
  type Tx,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotifyReason } from '../notify/reasons.ts';
import { messagesToArm } from './arm.ts';
import { rescheduleInput, type ChatDecider, type Decision } from './decide.ts';
import { NOTHING, runChatReschedule } from './job.ts';

// H-227: the professional agreed a new time in the chat ("vem 9 então"); after the quiet wait the
// appointment follows. The model is a fake: no paid call. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const TZ = 'America/Sao_Paulo';
const DAY_MS = 86_400_000;
const day = toLocalIso(new Date(Date.now() + 2 * DAY_MS), TZ).slice(0, 10);
const yesterday = toLocalIso(new Date(Date.now() - DAY_MS), TZ).slice(0, 10);
const at = (time: string, date = day) => new Date(`${date}T${time}:00-03:00`);
const CHAT: readonly [MessageAuthor, string][] = [
  [MessageAuthor.human, '16 você consegue?'],
  [MessageAuthor.patient, 'não consigo'],
  [MessageAuthor.human, 'Vem 9 então'],
  [MessageAuthor.patient, 'Ok as 9 to ai'],
];

let tenantId = '';
let conversationId = '';
let channelId = '';
let appointmentId = '';
let armedAt = new Date();
const ref = { contactId: '', professionalId: '', serviceId: '' };
const inTenant = <T>(work: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, work);

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Remarcação (fictício)', slug: `h227-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await inTenant(async (tx) => {
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
    ref.contactId = (
      await tx.contact.create({ data: { tenantId, bsuid: 'BR.H227', name: 'Júlio Teste' } })
    ).id;
    ref.professionalId = (
      await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } })
    ).id;
    ref.serviceId = (
      await tx.service.create({
        data: { tenantId, name: 'Ajuste', durationMinutes: 40, priceCents: 15_000 },
      })
    ).id;
    conversationId = (
      await tx.conversation.create({ data: { tenantId, channelId, contactId: ref.contactId } })
    ).id;
  });
  appointmentId = (await book(at('09:20'))).id;
  for (const [author, text] of CHAT) await say(author, text);
  armedAt = new Date();
});

function book(startsAt: Date, contactId = ref.contactId) {
  return inTenant((tx) =>
    tx.appointment.create({
      data: {
        tenantId,
        ...ref,
        contactId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 40 * 60_000),
      },
    }),
  );
}

function say(author: MessageAuthor, text: string) {
  const inbound = author === MessageAuthor.patient;
  return inTenant((tx) =>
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
}

const agreed = (over: Partial<Decision> = {}): Decision => ({
  agreed: true,
  appointmentId,
  date: day,
  time: '09:00',
  attendee: null,
  ...over,
});
const fake = (decision: Decision) => vi.fn<ChatDecider>(() => Promise.resolve(decision));
const run = (decide: ChatDecider) =>
  runChatReschedule({ db, decide }, { tenantId, conversationId, at: armedAt });
const liveTimes = async () =>
  (
    await inTenant((tx) =>
      tx.appointment.findMany({
        where: { contactId: ref.contactId, status: AppointmentStatus.scheduled },
      }),
    )
  ).map((one) => one.startsAt);

describe('the professional reschedules in the chat (H-227)', () => {
  it('applies the agreed time, keeps the length, records it, and never tries it twice', async () => {
    const decide = fake(agreed());
    expect(await run(decide)).toBe(ChatRescheduleOutcome.moved);
    const input = decide.mock.calls[0]?.[0];
    expect(input && rescheduleInput(input)).toContain('profissional: Vem 9 então');
    const moved = await inTenant((tx) =>
      tx.appointment.findFirstOrThrow({ where: { status: AppointmentStatus.scheduled } }),
    );
    expect(moved.startsAt).toEqual(at('09:00'));
    expect(moved.endsAt).toEqual(at('09:40'));
    const rows = await inTenant((tx) => tx.chatReschedule.findMany());
    expect(rows).toMatchObject([
      {
        outcome: ChatRescheduleOutcome.moved,
        fromAppointmentId: appointmentId,
        toAppointmentId: moved.id,
      },
    ]);
    // Undone or not, the same agreement in the chat does not move it again.
    await inTenant((tx) =>
      tx.appointment.updateMany({
        where: { id: moved.id },
        data: { startsAt: at('09:20'), endsAt: at('10:00') },
      }),
    );
    expect(await run(fake(agreed({ appointmentId: moved.id })))).toBe(NOTHING);
  });

  it('a proposal the patient refused changes nothing', async () => {
    expect(
      await run(
        fake({ agreed: false, appointmentId: null, date: null, time: null, attendee: null }),
      ),
    ).toBe(NOTHING);
    expect(await liveTimes()).toEqual([at('09:20')]);
  });

  it('a time in the past, an unknown appointment or garbage changes nothing', async () => {
    expect(await run(fake(agreed({ date: yesterday })))).toBe(NOTHING);
    expect(await run(fake(agreed({ appointmentId: randomUUID() })))).toBe(NOTHING);
    expect(await run(fake(agreed({ time: '25:99' })))).toBe(NOTHING);
    expect(await liveTimes()).toEqual([at('09:20')]);
  });

  it('a time taken by another appointment records a failed try and keeps the old one', async () => {
    const other = await inTenant((tx) =>
      tx.contact.create({ data: { tenantId, bsuid: 'BR.H227B', name: 'Outra Teste' } }),
    );
    await book(at('08:30'), other.id);
    const tell = vi.fn();
    const target = { tenantId, conversationId, at: armedAt };
    const outcome = await runChatReschedule({ db, decide: fake(agreed()), tell }, target);
    expect(outcome).toBe(ChatRescheduleOutcome.failed);
    expect(tell).toHaveBeenCalledWith(target, NotifyReason.chatMoveFailed);
    expect(await liveTimes()).toEqual([at('09:20')]);
    const rows = await inTenant((tx) => tx.chatReschedule.findMany());
    expect(rows).toMatchObject([{ outcome: ChatRescheduleOutcome.failed, toAppointmentId: null }]);
  });

  it('debounce: a newer message of the professional skips this job, with no model call', async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    await say(MessageAuthor.human, 'Fechou');
    const decide = fake(agreed());
    expect(await run(decide)).toBe(NOTHING);
    expect(decide).not.toHaveBeenCalled();
  });

  it('the patient answers later, with the professional: their message arms the check (H-258)', async () => {
    const said = await say(MessageAuthor.patient, 'Pode sim');
    const event = {
      kind: InboundKind.message,
      providerMessageId: said.providerMessageId ?? '',
      contact: {},
      at: new Date(),
      content: { type: ContentType.text, text: 'Pode sim' },
    };
    const armed = () => inTenant((tx) => messagesToArm(tx, { channelId, events: [event] }));
    expect(await armed()).toEqual([]); // the assistant has the conversation: its turn answers
    await inTenant((tx) => tx.conversation.updateMany({ data: { control: 'human' } }));
    expect(await armed()).toEqual([{ conversationId, at: said.createdAt }]);
    const decide = fake(agreed());
    expect(await run(decide)).toBe(NOTHING); // the older job leaves it to the newer one
    armedAt = said.createdAt;
    expect(await run(decide)).toBe(ChatRescheduleOutcome.moved);
  });

  it('what was said before the visit was booked is not read (H-258)', async () => {
    await inTenant((tx) => tx.appointment.updateMany({ data: { createdAt: new Date() } }));
    const decide = fake({
      agreed: false,
      appointmentId: null,
      date: null,
      time: null,
      attendee: null,
    });
    await run(decide);
    expect(decide.mock.calls[0]?.[0].lines).toEqual([]);
  });

  it('no live future appointment: no model call', async () => {
    await inTenant((tx) =>
      tx.appointment.updateMany({
        data: { startsAt: at('09:20', yesterday), endsAt: at('10:00', yesterday) },
      }),
    );
    const decide = fake(agreed());
    expect(await run(decide)).toBe(NOTHING);
    expect(decide).not.toHaveBeenCalled();
  });
});
