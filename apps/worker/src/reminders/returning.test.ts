import { randomUUID } from 'node:crypto';
import { AppointmentStatus, createDb } from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { compose } from './compose.ts';
import { sweepScheduledMessages } from './sweep.ts';

// H-281: the text for who is already a client, inside and outside the 24 h window. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 2 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-03T12:00:00Z');
const HOUR = 3_600_000;
const NEXT = new Date(NOW.getTime() + 24 * HOUR);
const PAST = new Date(NOW.getTime() - 240 * HOUR);
const BELL = 'Toque a campainha';
const OWN = { confirmationReturning: 'Oi de novo, {nome}! {endereco}. É só entrar.' };

let tenantId = '';
let base = { tenantId: '', professionalId: '', contactId: '', serviceId: '', locationId: '' };
let conversationId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Retorno (fictício)', slug: `ret-${randomUUID()}`, autoMessages: OWN },
  });
  tenantId = tenant.id;
  await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const location = await tx.location.create({
      data: { tenantId, name: 'Sede', address: 'Rua Exemplo, 100', arrivalInstructions: BELL },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Ana Exemplo' },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    conversationId = conversation.id;
    base = {
      tenantId,
      professionalId: professional.id,
      contactId: contact.id,
      serviceId: service.id,
      locationId: location.id,
    };
  });
});

const book = (startsAt: Date, extra: { status?: AppointmentStatus; attendeeName?: string } = {}) =>
  db.withTenant(tenantId, (tx) =>
    tx.appointment.create({
      data: { ...base, startsAt, endsAt: new Date(startsAt.getTime() + HOUR), ...extra },
    }),
  );
const mark = () =>
  db.withTenant(tenantId, (tx) => tx.contact.updateMany({ data: { returningClient: true } }));

async function composed(attendeeName?: string) {
  const { id: appointmentId } = await book(NEXT, attendeeName ? { attendeeName } : {});
  return db.withTenant(tenantId, async (tx) => {
    const { contactId } = base;
    const message = await tx.scheduledMessage.create({
      data: {
        tenantId,
        contactId,
        appointmentId,
        conversationId,
        kind: 'confirmation',
        sendAt: NOW,
      },
      include: { appointment: { include: { service: true, location: true } } },
    });
    if (!message.appointment) throw new Error('no appointment');
    return compose(tx, {
      message,
      appointment: message.appointment,
      now: NOW,
      templateButtons: false,
      official: true,
    });
  });
}

describe('text for who is already a client', () => {
  it('sends the common text, with how to arrive, to a newcomer', async () => {
    const sent = await composed();
    expect(sent.windowText).toContain(BELL);
    expect(sent.templateText).toContain(BELL);
  });

  it('sends the other text after an earlier visit, and the template without how to arrive', async () => {
    await book(PAST);
    const sent = await composed();
    expect(sent.windowText).toBe('Oi de novo, Ana! Rua Exemplo, 100. É só entrar.');
    expect(sent.templateText).toContain('Rua Exemplo, 100');
    expect(sent.templateText).not.toContain(BELL);
  });

  it('counts who the professional marked', async () => {
    await mark();
    expect((await composed()).windowText).not.toContain(BELL);
  });

  it('gives a newcomer booked by a known client the common text', async () => {
    await mark();
    await book(PAST);
    expect((await composed('Bia Exemplo')).windowText).toContain(BELL);
  });

  it('ignores a missed, cancelled or still future visit', async () => {
    await book(PAST, { status: AppointmentStatus.no_show });
    await book(new Date(PAST.getTime() + 2 * HOUR), { status: AppointmentStatus.cancelled });
    await book(new Date(NOW.getTime() + 2 * HOUR));
    expect((await composed()).windowText).toContain(BELL);
  });
});

describe('switches of the confirmation and the reminders (H-290)', () => {
  const schedule = async (kind: 'confirmation' | 'reminder', startsAt = NEXT) => {
    const { id: appointmentId } = await book(startsAt);
    const ids = { tenantId, contactId: base.contactId, appointmentId, conversationId };
    await db.withTenant(tenantId, (tx) =>
      tx.scheduledMessage.create({ data: { ...ids, kind, sendAt: NOW } }),
    );
  };
  const sweep = async () => {
    const names: string[] = [];
    const providerMessageId = () => Promise.resolve({ providerMessageId: randomUUID() });
    const channel = {
      send: providerMessageId,
      sendTemplate: (_tx: unknown, { template }: { template: { name: string } }) => {
        names.push(template.name);
        return providerMessageId();
      },
    };
    await sweepScheduledMessages({ db, channel, alert: vi.fn(), now: NOW, onlyTenantId: tenantId });
    return names;
  };
  const set = (data: { confirmationEnabled?: boolean; remindersEnabled?: boolean }) =>
    db.client.tenant.update({ where: { id: tenantId }, data });

  it('each one holds only its own message', async () => {
    await set({ remindersEnabled: false });
    await schedule('reminder');
    expect(await sweep()).toEqual([]);
    await schedule('confirmation', new Date(NEXT.getTime() + 2 * HOUR));
    expect(await sweep()).toEqual(['agendamento_confirmado']);
  });

  it('what was booked while it was off goes out when it is back on in time', async () => {
    await set({ remindersEnabled: false });
    await schedule('reminder');
    await set({ remindersEnabled: true });
    expect(await sweep()).toEqual(['lembrete_agendamento']);
  });
});
