import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind, type InboundEvent, type MessageContent } from '@app/channels';
import { MS_PER_DAY, SatisfactionScore } from '@app/core';
import {
  AppointmentStatus,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  ScheduledMessageKind,
  ScheduledMessageState,
  createDb,
  type Tx,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { applyInboundEvents } from './apply.ts';

// JOR-07 (H-134): the answer to the survey is read by code (button or digit), kept as a score and
// answered by the worker; anything else is a normal message and gets a turn. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const BSUID = 'BR.JOR07';
const HOUR_MS = 3_600_000;
let tenantId = '';
let channelId = '';
let appointmentId = '';
let sequence = 0;

const inTenant = <T>(work: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, work);

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Satisfação (fictício)', slug: `jor07-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await inTenant(async (tx) => {
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
    const contact = await tx.contact.create({ data: { tenantId, bsuid: BSUID, name: 'Ana' } });
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 15_000 },
    });
    const startsAt = new Date(Date.now() - 5 * HOUR_MS);
    const appointment = await tx.appointment.create({
      data: {
        tenantId,
        contactId: contact.id,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        status: AppointmentStatus.completed,
      },
    });
    appointmentId = appointment.id;
  });
});

const asked = (sentAgo = HOUR_MS) =>
  inTenant(async (tx) => {
    const contact = await tx.contact.findFirstOrThrow();
    await tx.scheduledMessage.create({
      data: {
        tenantId,
        contactId: contact.id,
        appointmentId,
        kind: ScheduledMessageKind.satisfaction_survey,
        state: ScheduledMessageState.sent,
        sendAt: new Date(Date.now() - sentAgo),
      },
    });
  });

function says(content: MessageContent): Promise<{ turns: number }> {
  sequence += 1;
  const event: InboundEvent = {
    kind: InboundKind.message,
    providerMessageId: `wamid.s${String(sequence)}`,
    contact: { bsuid: BSUID },
    at: new Date(),
    content,
  };
  return inTenant(async (tx) => {
    const result = await applyInboundEvents(tx, { tenantId, channelId, events: [event] });
    return { turns: result.turns.length };
  });
}

const text = (body: string): MessageContent => ({ type: ContentType.text, text: body });
const scores = () => inTenant((tx) => tx.satisfactionResponse.findMany());

describe('survey answer on the inbound path (H-134)', () => {
  it('reads a button tap and keeps only the score; no model turn', async () => {
    await asked();
    const tap = {
      type: ContentType.interactiveReply,
      id: 'poderia melhorar',
      title: 'Poderia melhorar',
    };
    expect(await says(tap)).toEqual({ turns: 0 });
    const rows = await scores();
    expect(rows).toMatchObject([{ appointmentId, score: SatisfactionScore.poor, handledAt: null }]);
    expect(Object.keys(rows[0] ?? {})).not.toContain('text');
  });

  it('reads the digit typed on the QR code connection', async () => {
    await asked();
    expect(await says(text('1'))).toEqual({ turns: 0 });
    expect((await scores())[0]?.score).toBe(SatisfactionScore.great);
  });

  it('one answer per appointment: a second tap changes nothing', async () => {
    await asked();
    await says(text('2'));
    await says(text('3'));
    expect((await scores()).map((row) => row.score)).toEqual([SatisfactionScore.good]);
  });

  it('free text, a clinical doubt included, is a normal message for the assistant (H-117)', async () => {
    await asked();
    expect(await says(text('foi bom, mas ainda dói, posso tomar remédio?'))).toEqual({ turns: 1 });
    expect(await scores()).toEqual([]);
  });

  it('a digit after the assistant spoke again answers that, not the survey (H-250)', async () => {
    await asked();
    await inTenant(async (tx) => {
      const contact = await tx.contact.findFirstOrThrow();
      const conversation = await tx.conversation.create({
        data: { tenantId, channelId, contactId: contact.id },
      });
      await tx.message.create({
        data: {
          tenantId,
          channelId,
          conversationId: conversation.id,
          direction: MessageDirection.outbound,
          author: MessageAuthor.ai,
          type: MessageType.text,
          status: MessageStatus.sent,
          text: 'Tenho 1) terça às 9h ou 2) quarta às 10h.',
        },
      });
    });
    expect(await says(text('2'))).toEqual({ turns: 1 });
    expect(await scores()).toEqual([]);
  });

  it('a digit without an open question (none sent, or too old) is a normal message', async () => {
    expect(await says(text('1'))).toEqual({ turns: 1 });
    await asked(3 * MS_PER_DAY);
    expect(await says(text('1'))).toEqual({ turns: 1 });
    expect(await scores()).toEqual([]);
  });
});
