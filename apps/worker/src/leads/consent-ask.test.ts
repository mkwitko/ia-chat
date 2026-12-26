import { randomUUID } from 'node:crypto';
import { CONSENT_BUTTONS, CONSENT_QUESTION, Feature } from '@app/core';
import {
  AppointmentStatus,
  ConsentKind,
  MessageAuthor,
  ScheduledMessageKind,
  ScheduledMessageState,
  createDb,
  recordOutbound,
  type Tx,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { turnOnFeature } from '../feature-fixture.ts';
import { recordConsentAnswer } from '../inbound/consent.ts';
import { sweepConsentAsks } from './consent-ask.ts';

// H-269 with the database and a fake channel. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-04-10T15:00:00Z');
const HOUR_MS = 3_600_000;
const hoursFromNow = (hours: number) => new Date(NOW.getTime() + hours * HOUR_MS);

let tenantId = '';
let ids = { contactId: '', conversationId: '', professionalId: '', serviceId: '' };
let sent: { text: string; buttons?: readonly string[] | undefined }[] = [];
const channel = {
  send: (_tx: unknown, input: { text: string; buttons?: readonly string[] | undefined }) => {
    sent.push(input);
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
};
const inTenant = <T>(work: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, work);
const sweep = () =>
  sweepConsentAsks({
    ...{ db, channel, now: NOW, onlyTenantId: tenantId },
    notify: vi.fn(() => Promise.resolve()),
    alert: vi.fn(),
  });

/** A visit of the same client marked "Compareceu" four hours ago. */
const visit = (hoursAgo: number) =>
  inTenant(async (tx) => {
    const { contactId, professionalId, serviceId } = ids;
    const { id } = await tx.appointment.create({
      data: {
        ...{ tenantId, contactId, professionalId, serviceId },
        startsAt: hoursFromNow(-hoursAgo),
        endsAt: hoursFromNow(1 - hoursAgo),
        status: AppointmentStatus.completed,
      },
    });
    await tx.$executeRaw`update appointments set updated_at = ${hoursFromNow(-4)} where id = ${id}::uuid`;
    return id;
  });

const answer = (text: string) =>
  inTenant((tx) =>
    recordConsentAnswer(tx, {
      ...{ tenantId, contactId: ids.contactId, conversationId: ids.conversationId },
      content: { type: 'text', text },
      now: new Date(),
    }),
  );
const consents = () =>
  inTenant((tx) => tx.consentEvent.findMany({ select: { kind: true, noticeText: true } }));
const setWindow = (windowExpiresAt: Date | null) =>
  inTenant((tx) => tx.conversation.updateMany({ data: { windowExpiresAt } }));

beforeEach(async () => {
  sent = [];
  const tenant = await db.client.tenant.create({
    data: { name: 'Consultório Exemplo', slug: `aceite-${randomUUID()}` },
  });
  tenantId = tenant.id;
  ids = await inTenant(async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Bia Exemplo' },
    });
    const row = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const conversation = await tx.conversation.create({
      data: {
        ...{ tenantId, channelId: row.id, contactId: contact.id },
        windowExpiresAt: hoursFromNow(1),
      },
    });
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 15_000 },
    });
    return {
      contactId: contact.id,
      conversationId: conversation.id,
      professionalId: professional.id,
      serviceId: service.id,
    };
  });
  await turnOnFeature(db, tenantId, Feature.returnAlert);
});

describe('consent question (H-269)', () => {
  it('asks once per client, however many visits', async () => {
    await visit(5);
    await visit(8);
    expect(await sweep()).toBe(1);
    expect(await sweep()).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toContain(CONSENT_QUESTION);
    expect(sent[0]?.buttons).toEqual(CONSENT_BUTTONS);
  });

  it('asks nothing where neither message is on', async () => {
    await inTenant((tx) => tx.featureSetting.updateMany({ data: { enabled: false } }));
    await visit(5);
    expect(await sweep()).toBe(0);
  });

  it('a closed window waits for the next visit', async () => {
    await setWindow(null);
    await visit(5);
    expect(await sweep()).toBe(0);
    await setWindow(hoursFromNow(1));
    await visit(8);
    expect(await sweep()).toBe(1);
  });

  it('waits while the satisfaction question is open', async () => {
    const appointmentId = await visit(5);
    await inTenant((tx) =>
      tx.scheduledMessage.create({
        data: {
          ...{ tenantId, contactId: ids.contactId, appointmentId, sendAt: hoursFromNow(-1) },
          kind: ScheduledMessageKind.satisfaction_survey,
          state: ScheduledMessageState.sent,
        },
      }),
    );
    expect(await sweep()).toBe(0);
  });
});

describe('the answer (H-269)', () => {
  beforeEach(async () => {
    await visit(5);
    await sweep();
  });

  it('keeps the first answer with the wording shown; a second tap changes nothing', async () => {
    expect(await answer('Pode avisar')).toBe(true);
    expect(await answer('Não, obrigado')).toBe(true);
    const [kept, ...rest] = await consents();
    expect(kept?.kind).toBe(ConsentKind.opt_in);
    expect(kept?.noticeText).toContain(CONSENT_QUESTION);
    expect(rest).toEqual([]);
  });

  it('a refusal is kept too', async () => {
    expect(await answer('não')).toBe(true);
    expect((await consents())[0]?.kind).toBe(ConsentKind.opt_out);
  });

  it('any other message gets the normal turn', async () => {
    expect(await answer('sim, e queria marcar quinta')).toBe(false);
    expect(await consents()).toEqual([]);
  });

  it('"sim" to something said later is not an agreement', async () => {
    await inTenant((tx) =>
      recordOutbound(tx, {
        ...{ tenantId, conversationId: ids.conversationId },
        author: MessageAuthor.system,
        text: 'Seu horário é amanhã às 9h. Confirma?',
        providerMessageId: `fake.${randomUUID()}`,
      }),
    );
    expect(await answer('sim')).toBe(false);
    expect(await consents()).toEqual([]);
  });
});
