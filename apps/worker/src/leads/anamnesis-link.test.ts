import { randomUUID } from 'node:crypto';
import { AnamnesisTrigger, AppointmentStatus, PaymentStatus, createDb } from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sweepAnamnesisLinks } from './anamnesis-link.ts';

// H-81 with the database and a fake channel: one questionnaire link after a client's first booking.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-03-10T12:00:00Z');
const HOUR_MS = 3_600_000;
const ORIGIN = 'https://painel.exemplo';
const QUESTIONS = [
  { text: 'O que trouxe você até aqui?', kind: 'text', options: [], enabled: true },
];

let tenantId = '';
let slot = 0;
let sent: string[] = [];
const channel = {
  send: (_tx: unknown, { text }: { conversationId: string; text: string }) => {
    sent.push(text);
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
};
const sweep = () =>
  sweepAnamnesisLinks({
    db,
    channel,
    notify: vi.fn(() => Promise.resolve()),
    alert: vi.fn(),
    now: NOW,
    webOrigin: ORIGIN,
    onlyTenantId: tenantId,
  });
const inTenant = <T>(work: Parameters<typeof db.withTenant<T>>[1]) => db.withTenant(tenantId, work);
const configure = (data: object) =>
  inTenant((tx) =>
    tx.anamnesisSettings.create({ data: { tenantId, questions: QUESTIONS, ...data } }),
  );

interface Booking {
  contactId?: string;
  status?: AppointmentStatus;
  hoursFromNow?: number;
}

async function book({
  contactId,
  status = AppointmentStatus.scheduled,
  hoursFromNow = 24,
}: Booking = {}) {
  return inTenant(async (tx) => {
    const professional =
      (await tx.professional.findFirst()) ??
      (await tx.professional.create({ data: { tenantId, name: 'Dra. Exemplo' } }));
    const service =
      (await tx.service.findFirst()) ??
      (await tx.service.create({
        data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
      }));
    const channelRow =
      (await tx.channel.findFirst()) ??
      (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }));
    const id =
      contactId ??
      (await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } })).id;
    if (!(await tx.conversation.findFirst({ where: { contactId: id } })))
      await tx.conversation.create({
        data: {
          tenantId,
          channelId: channelRow.id,
          contactId: id,
          windowExpiresAt: new Date(NOW.getTime() + HOUR_MS),
        },
      });
    slot += 2;
    const startsAt = new Date(NOW.getTime() + (hoursFromNow + slot) * HOUR_MS);
    const appointment = await tx.appointment.create({
      data: {
        tenantId,
        contactId: id,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        status,
        createdAt: new Date(NOW.getTime() - HOUR_MS),
      },
    });
    return { contactId: id, appointmentId: appointment.id };
  });
}

beforeEach(async () => {
  sent = [];
  slot = 0;
  const tenant = await db.client.tenant.create({
    data: { name: 'Clínica Exemplo (fictício)', slug: `ana-${randomUUID()}` },
  });
  tenantId = tenant.id;
});

describe('anamnesis link after a first booking', () => {
  it('is off by default and when set to link only', async () => {
    await book();
    expect(await sweep()).toBe(0);
    await configure({ enabled: true, trigger: AnamnesisTrigger.link_only });
    expect(await sweep()).toBe(0);
    expect(sent).toEqual([]);
  });

  it('sends one fixed message with the link, once per client, and stores no secret', async () => {
    await configure({ enabled: true });
    const first = await book();
    await book({ contactId: first.contactId });
    expect(await sweep()).toBe(1);
    expect(await sweep()).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('pular');
    expect(sent[0]).toContain(`${ORIGIN}/anamnese#${tenantId}.`);
    const forms = await inTenant((tx) => tx.anamnesisForm.findMany());
    expect(forms).toHaveLength(1);
    expect(forms[0]?.sentAt).toEqual(NOW);
    const secret = sent[0]?.split('.').pop() ?? '';
    expect(JSON.stringify(forms)).not.toContain(secret);
  });

  it('skips a client already seen and a booking waiting for its deposit', async () => {
    await configure({ enabled: true });
    const seen = await book({ status: AppointmentStatus.completed, hoursFromNow: -48 });
    await book({ contactId: seen.contactId });
    const waiting = await book();
    await inTenant((tx) =>
      tx.payment.create({
        data: {
          tenantId,
          appointmentId: waiting.appointmentId,
          amountCents: 5_000,
          provider: 'pix',
          status: PaymentStatus.pending,
        },
      }),
    );
    expect(await sweep()).toBe(0);
  });
});
