import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind } from '@app/channels';
import {
  AppointmentStatus,
  ConversationControl,
  createDb,
  ScheduledMessageKind,
  ScheduledMessageState,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { NotifyReason } from '../notify/reasons.ts';
import { applyInboundEvents } from './apply.ts';

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const HOUR_MS = 3_600_000;
const contact = { bsuid: `BR.${randomUUID()}` };
let tenantId = '';
let channelId = '';

function tap(title: string) {
  const event = {
    kind: InboundKind.message,
    providerMessageId: `wamid.${randomUUID()}`,
    contact,
    at: new Date(),
    content: { type: ContentType.interactiveReply, id: title.toLowerCase(), title },
  };
  return db.withTenant(tenantId, (tx) =>
    applyInboundEvents(tx, { tenantId, channelId, events: [event] }),
  );
}
const statusNow = () =>
  db.withTenant(tenantId, async (tx) => (await tx.appointment.findFirstOrThrow()).status);

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Lembrete (fictício)', slug: `tap-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await db.withTenant(tenantId, async (tx) => {
    channelId = (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } })).id;
    const { id: contactId } = await tx.contact.create({ data: { tenantId, ...contact } });
    await tx.conversation.create({
      data: { tenantId, channelId, contactId, control: ConversationControl.human },
    });
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 15_000 },
    });
    const startsAt = new Date(Date.now() + 24 * HOUR_MS);
    const { id: appointmentId } = await tx.appointment.create({
      data: {
        ...{ tenantId, contactId, professionalId: professional.id, serviceId: service.id },
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
      },
    });
    await tx.scheduledMessage.create({
      data: {
        ...{ tenantId, contactId, appointmentId, sendAt: new Date() },
        kind: ScheduledMessageKind.reminder,
        state: ScheduledMessageState.sent,
      },
    });
  });
});

describe('reminder buttons while the professional has the conversation (H-251)', () => {
  it('"Confirmar" confirms the appointment; no turn, no notice', async () => {
    expect(await tap('Confirmar')).toMatchObject({ turns: [], usage: [] });
    expect(await statusNow()).toBe(AppointmentStatus.confirmed);
  });

  it('"Remarcar" tells the professional and changes nothing', async () => {
    const { turns, usage } = await tap('Remarcar');
    expect(turns).toEqual([]);
    expect(usage).toMatchObject([{ reason: NotifyReason.reminderMove }]);
    expect(await statusNow()).toBe(AppointmentStatus.scheduled);
  });
});
