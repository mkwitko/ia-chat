import { randomUUID } from 'node:crypto';
import {
  AppointmentStatus,
  ConsentActor,
  ConsentCategory,
  ConsentKind,
  ConsentSource,
  ScheduledMessageKind,
  ScheduledMessageState,
  createDb,
  recordConsent,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ReminderChannel } from './deliver.ts';
import { sweepScheduledMessages } from './sweep.ts';

// E-22 with the database and a fake channel: RF-46, RF-47, A-15 and M-01.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-03T12:00:00Z');
const STARTS_AT = new Date('2027-01-04T12:00:00Z');
const WINDOW_OPEN = new Date('2027-01-04T11:00:00Z');

let tenantId = '';
let contactId = '';
let conversationId = '';
let appointmentId = '';
let sent: { via: 'text' | 'template'; body: string }[] = [];
let buttonsSent: (readonly string[] | undefined)[] = [];
let channel: ReminderChannel;

beforeEach(async () => {
  sent = [];
  buttonsSent = [];
  channel = {
    send: (_tx, { text, buttons }) => {
      sent.push({ via: 'text', body: text });
      buttonsSent.push(buttons);
      return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
    },
    sendTemplate: (_tx, { template, vars }) => {
      sent.push({ via: 'template', body: `${template.name}:${vars.join('|')}` });
      buttonsSent.push(template.buttons);
      return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
    },
  };
  const tenant = await db.client.tenant.create({
    data: { name: 'Lembretes (fictício)', slug: `rem-${randomUUID()}` },
  });
  tenantId = tenant.id;
  ({ contactId, conversationId, appointmentId } = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const location = await tx.location.create({
      data: { tenantId, name: 'Sede', address: 'Rua Exemplo, 100' },
    });
    const channelRow = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channelRow.id, contactId: contact.id },
    });
    const appointment = await tx.appointment.create({
      data: {
        tenantId,
        professionalId: professional.id,
        contactId: contact.id,
        serviceId: service.id,
        locationId: location.id,
        startsAt: STARTS_AT,
        endsAt: new Date(STARTS_AT.getTime() + 3_600_000),
      },
    });
    return {
      contactId: contact.id,
      conversationId: conversation.id,
      appointmentId: appointment.id,
    };
  }));
});

const schedule = (kind: ScheduledMessageKind, sequence = 0) =>
  db.withTenant(tenantId, (tx) =>
    tx.scheduledMessage.create({
      data: { tenantId, contactId, appointmentId, conversationId, kind, sequence, sendAt: NOW },
    }),
  );
const openWindow = () =>
  db.withTenant(tenantId, (tx) =>
    tx.conversation.update({
      where: { id: conversationId },
      data: { windowExpiresAt: WINDOW_OPEN },
    }),
  );
const sweep = () =>
  sweepScheduledMessages({ db, channel, alert: vi.fn(), now: NOW, onlyTenantId: tenantId });
const stateOf = (id: string) =>
  db.withTenant(tenantId, (tx) =>
    tx.scheduledMessage.findUniqueOrThrow({ where: { id } }).then((row) => row.state),
  );

const setStatus = (status: AppointmentStatus) =>
  db.withTenant(tenantId, (tx) => tx.appointment.updateMany({ data: { status } }));

describe('reminder sweep', () => {
  it('sends free text inside the 24 h window and records the message', async () => {
    await openWindow();
    const { id } = await schedule(ScheduledMessageKind.confirmation);
    expect((await sweep()).sent).toBe(1);
    expect(sent).toEqual([
      {
        via: 'text',
        body: '✅ *Agendamento confirmado*\n\nSessão\n04/01/2027 às 09:00\n📍 Rua Exemplo, 100\n\nQualquer dúvida, estou à disposição.',
      },
    ]);
    expect(await stateOf(id)).toBe(ScheduledMessageState.sent);
    const stored = await db.withTenant(tenantId, (tx) =>
      tx.message.count({ where: { conversationId } }),
    );
    expect(stored).toBe(1);
  });

  it('sends the approved template outside the window', async () => {
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent).toEqual([
      { via: 'template', body: 'lembrete_agendamento:Sessão|04/01/2027|09:00|Rua Exemplo, 100' },
    ]);
  });

  it('a reminder with no conversation to go through raises an alert', async () => {
    const alert = vi.fn();
    await schedule(ScheduledMessageKind.reminder);
    await db.withTenant(tenantId, async (tx) => {
      await tx.scheduledMessage.updateMany({ data: { conversationId: null } });
      await tx.conversation.deleteMany();
    });
    await sweepScheduledMessages({ db, channel, alert, now: NOW, onlyTenantId: tenantId });
    expect(alert).toHaveBeenCalledOnce();
  });

  it('holds the second reminder back when the window is closed', async () => {
    const { id } = await schedule(ScheduledMessageKind.reminder, 1);
    expect((await sweep()).window_closed).toBe(1);
    expect(sent).toEqual([]);
    expect(await stateOf(id)).toBe(ScheduledMessageState.cancelled);
  });

  it('sends nothing to a contact who opted out (M-01, A-15)', async () => {
    await openWindow();
    const { id } = await schedule(ScheduledMessageKind.reminder);
    await db.withTenant(tenantId, (tx) =>
      recordConsent(tx, {
        tenantId,
        contactId,
        kind: ConsentKind.opt_out,
        category: ConsentCategory.all,
        source: ConsentSource.patient_message,
        actor: { type: ConsentActor.contact },
        now: NOW,
      }),
    );
    expect((await sweep()).refused).toBe(1);
    expect(sent).toEqual([]);
    expect(await stateOf(id)).toBe(ScheduledMessageState.cancelled);
  });

  it('sends nothing for a cancelled appointment even if the row was left behind (A-15)', async () => {
    await openWindow();
    const { id } = await schedule(ScheduledMessageKind.reminder);
    await setStatus(AppointmentStatus.cancelled);
    expect((await sweep()).refused).toBe(1);
    expect(sent).toEqual([]);
    expect(await stateOf(id)).toBe(ScheduledMessageState.cancelled);
  });

  it('does not touch a message that is not due yet', async () => {
    const later = await db.withTenant(tenantId, (tx) =>
      tx.scheduledMessage.create({
        data: {
          tenantId,
          contactId,
          appointmentId,
          conversationId,
          kind: ScheduledMessageKind.reminder,
          sendAt: new Date(NOW.getTime() + 60_000),
        },
      }),
    );
    await sweep();
    expect(sent).toEqual([]);
    expect(await stateOf(later.id)).toBe(ScheduledMessageState.scheduled);
  });

  it('tries a failed send again later, then fails it with one alert (H-241)', async () => {
    const { id } = await schedule(ScheduledMessageKind.reminder);
    const alert = vi.fn();
    const attempt = (now: Date, sendTemplate = channel.sendTemplate) =>
      sweepScheduledMessages({
        db,
        channel: { ...channel, sendTemplate },
        alert,
        now,
        onlyTenantId: tenantId,
      });
    const down = () => Promise.reject(new Error('channel down'));
    const after = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
    expect((await attempt(NOW, down)).retried).toBe(1);
    expect((await attempt(NOW)).sent).toBe(0); // not before its time
    for (const minutes of [1, 6, 21]) expect((await attempt(after(minutes), down)).retried).toBe(1);
    expect(alert).not.toHaveBeenCalled();
    expect((await attempt(after(81), down)).failed).toBe(1);
    expect(alert).toHaveBeenCalledOnce();
    expect(await stateOf(id)).toBe(ScheduledMessageState.failed);
  });

  it('sends on the retry when the channel is back', async () => {
    const { id } = await schedule(ScheduledMessageKind.reminder);
    const { sendTemplate } = channel;
    channel.sendTemplate = () => Promise.reject(new Error('channel down'));
    await sweep();
    channel.sendTemplate = sendTemplate;
    const now = new Date(NOW.getTime() + 60_000);
    await sweepScheduledMessages({ db, channel, alert: vi.fn(), now, onlyTenantId: tenantId });
    expect(sent).toHaveLength(1);
    expect(await stateOf(id)).toBe(ScheduledMessageState.sent);
  });
});

describe('extra reminder and buttons (H-105, H-106)', () => {
  const turnOn = (feature: 'reminder_buttons' | 'no_show_risk_reminder') =>
    db.withTenant(tenantId, async (tx) => {
      await tx.tenant.update({ where: { id: tenantId }, data: { plan: 'agenda' } });
      await tx.featureSetting.create({ data: { tenantId, feature, enabled: true } });
    });

  it('sends the extra reminder as its own template and skips it once confirmed', async () => {
    const { id } = await schedule(ScheduledMessageKind.risk_reminder);
    await sweep();
    expect(sent[0]?.body).toBe(
      'lembrete_confirmacao_reforcado:Sessão|04/01/2027|09:00|Rua Exemplo, 100',
    );
    expect(await stateOf(id)).toBe(ScheduledMessageState.sent);
    sent = [];
    const second = await schedule(ScheduledMessageKind.risk_reminder);
    await setStatus(AppointmentStatus.confirmed);
    expect((await sweep()).refused).toBe(1);
    expect(sent).toEqual([]);
    expect(await stateOf(second.id)).toBe(ScheduledMessageState.cancelled);
  });

  it('uses the button template outside the window and buttons inside it', async () => {
    await turnOn('reminder_buttons');
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[0]?.body).toMatch(/^lembrete_agendamento_botoes:/);
    expect(buttonsSent[0]).toEqual(['Confirmar', 'Remarcar']);
    await openWindow();
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[1]?.via).toBe('text');
    expect(sent[1]?.body).toContain('Lembrete do seu horário');
    expect(buttonsSent[1]).toEqual(['Confirmar', 'Remarcar']);
    await setStatus(AppointmentStatus.confirmed); // H-262: reminded, not asked again
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[2]?.body).toContain('Seu horário está chegando');
    expect(buttonsSent[2]).toBeUndefined();
  });

  it('inside the window the reminder always has buttons on the official channel, switch or not', async () => {
    await openWindow();
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(buttonsSent[0]).toEqual(['Confirmar', 'Remarcar']);
    expect(sent[0]?.body).not.toContain('CONFIRMAR');
  });

  it('sends the own text of the business inside the window, never outside it (H-212)', async () => {
    await db.client.tenant.update({
      where: { id: tenantId },
      data: { autoMessages: { reminder: 'Oi {nome}! {servico} às {hora} em {consultorio}.' } },
    });
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[0]?.body).toMatch(/^lembrete_agendamento:/);
    await openWindow();
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[1]?.body).toBe('Oi tudo bem! Sessão às 09:00 em Lembretes (fictício).');
  });

  it('spells out CONFIRMAR and REMARCAR on the QR code channel, without buttons', async () => {
    await openWindow();
    await db.withTenant(tenantId, (tx) =>
      tx.channel.updateMany({ where: { tenantId }, data: { kind: 'qr_gateway' } }),
    );
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[0]?.body).toContain('Responda *CONFIRMAR* para confirmar ou *REMARCAR*');
    expect(buttonsSent[0]).toBeUndefined();
  });

  it('keeps the typed instructions without the switch and on the QR code channel', async () => {
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[0]?.body).toMatch(/^lembrete_agendamento:/);
    await turnOn('reminder_buttons');
    await db.withTenant(tenantId, (tx) =>
      tx.channel.updateMany({ where: { tenantId }, data: { kind: 'qr_gateway' } }),
    );
    await schedule(ScheduledMessageKind.reminder);
    await sweep();
    expect(sent[1]?.body).toMatch(/^lembrete_agendamento:/);
    expect(buttonsSent[1]).toBeUndefined();
  });
});
