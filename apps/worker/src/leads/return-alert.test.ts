import { randomUUID } from 'node:crypto';
import { Feature, MS_PER_DAY, RETURN_LOOKBACK_DAYS } from '@app/core';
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
  type Tx,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { turnOnFeature } from '../feature-fixture.ts';
import { sweepReturnAlerts } from './return-alert.ts';

// H-104 with the database and a fake channel: one return invitation per cycle.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-06-01T12:00:00Z');
const HOUR_MS = 3_600_000;
const AFTER_DAYS = 30;

let tenantId = '';
let serviceId = '';
let professionalId = '';
let clients = 0;
let sent: { via: 'text' | 'template'; body: string }[] = [];
const channel = {
  send: (_tx: unknown, { text }: { text: string }) => {
    sent.push({ via: 'text', body: text });
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
  sendTemplate: (_tx: unknown, { template }: { template: { name: string } }) => {
    sent.push({ via: 'template', body: template.name });
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
};
const daysAgo = (days: number) => new Date(NOW.getTime() - days * MS_PER_DAY);
const inTenant = <T>(work: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, work);
const sweep = () =>
  sweepReturnAlerts({
    db,
    channel,
    notify: vi.fn(() => Promise.resolve()),
    alert: vi.fn(),
    now: NOW,
    onlyTenantId: tenantId,
  });
const ledger = () =>
  inTenant((tx) =>
    tx.scheduledMessage.findMany({ where: { kind: ScheduledMessageKind.return_alert } }),
  );

const visit = (tx: Tx, input: { contactId: string; startsAt: Date; status: AppointmentStatus }) =>
  tx.appointment.create({
    data: {
      tenantId,
      professionalId,
      serviceId,
      contactId: input.contactId,
      startsAt: input.startsAt,
      endsAt: new Date(input.startsAt.getTime() + HOUR_MS),
      status: input.status,
    },
  });

const optIn = (tx: Tx, contactId: string) =>
  recordConsent(tx, {
    tenantId,
    contactId,
    kind: ConsentKind.opt_in,
    category: ConsentCategory.marketing,
    source: ConsentSource.patient_message,
    actor: { type: ConsentActor.contact },
    now: daysAgo(100),
  });

interface Client {
  daysSinceVisit?: number;
  marketing?: boolean;
  windowOpen?: boolean;
  kind?: 'cloud_api' | 'qr_gateway';
}

/** A client attended `daysSinceVisit` days ago, with a conversation and marketing opt-in. */
function client({ daysSinceVisit = 31, marketing = true, windowOpen = false, kind }: Client = {}) {
  return inTenant(async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Joana Exemplo' },
    });
    const channelRow = await tx.channel.create({ data: { tenantId, kind: kind ?? 'cloud_api' } });
    await tx.conversation.create({
      data: {
        tenantId,
        channelId: channelRow.id,
        contactId: contact.id,
        windowExpiresAt: windowOpen ? new Date(NOW.getTime() + HOUR_MS) : null,
      },
    });
    if (marketing) await optIn(tx, contact.id);
    clients += 1;
    const startsAt = new Date(daysAgo(daysSinceVisit).getTime() + clients * 2 * HOUR_MS); // no overlap
    const status = AppointmentStatus.completed;
    const appointment = await visit(tx, { contactId: contact.id, startsAt, status });
    return { contactId: contact.id, appointmentId: appointment.id };
  });
}

const setReturnAfter = (returnAfterDays: number) =>
  db.client.tenant.update({ where: { id: tenantId }, data: { returnAfterDays } });

beforeEach(async () => {
  sent = [];
  clients = 0;
  const tenant = await db.client.tenant.create({
    data: { name: 'Consultório Exemplo', slug: `ret-${randomUUID()}` },
  });
  tenantId = tenant.id;
  ({ serviceId, professionalId } = await inTenant(async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: {
        tenantId,
        name: 'Sessão',
        durationMinutes: 60,
        priceCents: 18_000,
      },
    });
    return { serviceId: service.id, professionalId: professional.id };
  }));
  await turnOnFeature(db, tenantId, Feature.returnAlert);
});

describe('return alert (H-104)', () => {
  it('sends text inside the 24 h window, once: the second sweep finds nothing', async () => {
    await client({ windowOpen: true });
    expect(await sweep()).toBe(1);
    expect(sent[0]?.via).toBe('text');
    expect(sent[0]?.body).toContain('Joana');
    expect(sent[0]?.body).toContain('Sessão');
    expect(await sweep()).toBe(0);
    expect((await ledger()).map((row) => row.state)).toEqual([ScheduledMessageState.sent]);
  });

  it('H-212: sends the own text inside the window, with the opt-out line added by the system', async () => {
    await db.client.tenant.update({
      where: { id: tenantId },
      data: { autoMessages: { returnAlert: 'Oi {nome}, que tal voltar para {servico}?' } },
    });
    await client({ windowOpen: true });
    await sweep();
    expect(sent[0]?.body).toBe(
      'Oi Joana, que tal voltar para Sessão?\n\nPara não receber mais avisos como este, responda PARAR.',
    );
  });

  it('goes as the approved template outside the window', async () => {
    await client();
    await sweep();
    expect(sent).toEqual([{ via: 'template', body: 'alerta_retorno' }]);
  });

  it('is not due before N days, nor after the lookback', async () => {
    await client({ daysSinceVisit: AFTER_DAYS - 1 });
    await client({ daysSinceVisit: AFTER_DAYS + RETURN_LOOKBACK_DAYS + 1 });
    expect(await sweep()).toBe(0);
  });

  it('never goes to a client who did not agree (H-269)', async () => {
    await client({ marketing: false, windowOpen: true });
    expect(await sweep()).toBe(0);
    expect(await ledger()).toEqual([]);
  });

  it('never goes to a client who opted out or who booked again', async () => {
    const out = await client();
    await inTenant((tx) =>
      recordConsent(tx, {
        tenantId,
        contactId: out.contactId,
        kind: ConsentKind.opt_out,
        category: ConsentCategory.all,
        source: ConsentSource.patient_message,
        actor: { type: ConsentActor.contact },
        now: daysAgo(1),
      }),
    );
    const booked = await client();
    await inTenant((tx) =>
      visit(tx, {
        contactId: booked.contactId,
        startsAt: new Date(NOW.getTime() + 3 * MS_PER_DAY),
        status: AppointmentStatus.scheduled,
      }),
    );
    expect(await sweep()).toBe(0);
    expect(sent).toEqual([]);
  });

  it('alerts only the last attended visit of the service', async () => {
    const old = await client({ daysSinceVisit: 40 });
    await inTenant((tx) =>
      visit(tx, {
        contactId: old.contactId,
        startsAt: daysAgo(35),
        status: AppointmentStatus.completed,
      }),
    );
    expect(await sweep()).toBe(1);
    expect((await ledger())[0]?.appointmentId).not.toBe(old.appointmentId);
  });

  it('waits for the business interval and does nothing with the switch off', async () => {
    await client();
    await setReturnAfter(AFTER_DAYS * 2);
    expect(await sweep()).toBe(0);
    await setReturnAfter(AFTER_DAYS);
    await inTenant((tx) =>
      tx.featureSetting.update({
        where: { tenantId_feature: { tenantId, feature: Feature.returnAlert } },
        data: { enabled: false },
      }),
    );
    expect(await sweep()).toBe(0);
  });

  it('H-135: the package interval counts from the last session of a finished package', async () => {
    const PACKAGE_DAYS = 14;
    const finished = await client({ daysSinceVisit: PACKAGE_DAYS + 1, windowOpen: true });
    const open = await client({ daysSinceVisit: PACKAGE_DAYS + 1, windowOpen: true });
    await inTenant(async (tx) => {
      for (const [{ contactId, appointmentId }, sessions] of [
        [finished, 1],
        [open, 2],
      ] as const) {
        const purchase = { name: 'Pacote', priceCents: 50_000, purchasedOn: daysAgo(60) };
        const pkg = await tx.clientPackage.create({
          data: { tenantId, contactId, sessions, returnAfterDays: PACKAGE_DAYS, ...purchase },
        });
        await tx.packageEntry.create({
          data: { tenantId, packageId: pkg.id, appointmentId, delta: 1, reason: 'attended' },
        });
      }
    });
    expect(await sweep()).toBe(1);
    expect((await ledger()).map((row) => row.appointmentId)).toEqual([finished.appointmentId]);
  });

  it('goes on the QR code connection too', async () => {
    await client({ kind: 'qr_gateway', windowOpen: true });
    expect(await sweep()).toBe(1);
    expect(sent[0]?.via).toBe('text');
  });

  it('records a refusal when a person holds the conversation and does not try again', async () => {
    const { contactId } = await client({ windowOpen: true });
    await inTenant((tx) =>
      tx.conversation.updateMany({ where: { contactId }, data: { control: 'human' } }),
    );
    expect(await sweep()).toBe(0);
    expect(sent).toEqual([]);
    expect((await ledger()).map((row) => row.state)).toEqual([ScheduledMessageState.cancelled]);
    expect(await sweep()).toBe(0);
  });
});
