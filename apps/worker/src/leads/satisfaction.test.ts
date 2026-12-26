import { randomUUID } from 'node:crypto';
import { Feature, MS_PER_DAY, SatisfactionScore } from '@app/core';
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
import { NotifyReason } from '../notify/reasons.ts';
import { sweepReviewRequests } from './review-request.ts';
import { sweepSatisfaction } from './satisfaction.ts';

// JOR-07 (H-134) with the database and a fake channel. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-04-10T15:00:00Z');
const HOUR_MS = 3_600_000;
const LINK = 'https://g.page/r/exemplo-ficticio/review';

let tenantId = '';
let sent: { text: string; buttons?: readonly string[] | undefined }[] = [];
const notify = vi.fn(() => Promise.resolve());
const channel = {
  send: (_tx: unknown, input: { text: string; buttons?: readonly string[] | undefined }) => {
    sent.push({ text: input.text, buttons: input.buttons });
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
  sendTemplate: vi.fn(() => Promise.resolve({ providerMessageId: 'never' })),
};
const deps = { db, channel, notify, alert: vi.fn(), now: NOW };
const inTenant = <T>(work: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, work);
const sweep = (now = NOW) => sweepSatisfaction({ ...deps, now, onlyTenantId: tenantId });

interface Visit {
  windowOpen?: boolean;
  kind?: 'cloud_api' | 'qr_gateway';
  marketing?: boolean;
}

/** A client marked "Compareceu" four hours ago, with a conversation. */
function visit({ windowOpen = true, kind = 'cloud_api', marketing = false }: Visit = {}) {
  return inTenant(async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Bia Exemplo' },
    });
    const channelRow = await tx.channel.create({ data: { tenantId, kind } });
    const windowExpiresAt = windowOpen ? new Date(NOW.getTime() + HOUR_MS) : null;
    await tx.conversation.create({
      data: { tenantId, channelId: channelRow.id, contactId: contact.id, windowExpiresAt },
    });
    if (marketing)
      await recordConsent(tx, {
        tenantId,
        contactId: contact.id,
        kind: ConsentKind.opt_in,
        category: ConsentCategory.marketing,
        source: ConsentSource.patient_message,
        actor: { type: ConsentActor.contact },
        now: new Date(NOW.getTime() - MS_PER_DAY),
      });
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 15_000 },
    });
    const startsAt = new Date(NOW.getTime() - 5 * HOUR_MS);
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
    const markedAt = new Date(NOW.getTime() - 4 * HOUR_MS);
    await tx.$executeRaw`update appointments set updated_at = ${markedAt} where id = ${appointment.id}::uuid`;
    return { contactId: contact.id, appointmentId: appointment.id };
  });
}

const answer = (ids: { contactId: string; appointmentId: string }, score: SatisfactionScore) =>
  inTenant((tx) => tx.satisfactionResponse.create({ data: { tenantId, ...ids, score } }));
const ledger = (kind: ScheduledMessageKind) =>
  inTenant((tx) => tx.scheduledMessage.findMany({ where: { kind } }));

const enableReview = async () => {
  await turnOnFeature(db, tenantId, Feature.reviewRequest);
  await db.client.tenant.update({
    where: { id: tenantId },
    data: { businessProfile: { reviewLink: LINK } },
  });
};

beforeEach(async () => {
  sent = [];
  notify.mockClear();
  const tenant = await db.client.tenant.create({
    data: { name: 'Consultório Exemplo', slug: `sat-${randomUUID()}` },
  });
  tenantId = tenant.id;
  await turnOnFeature(db, tenantId, Feature.satisfactionSurvey);
});

describe('satisfaction question (H-134)', () => {
  it('asks once per attended appointment, with three buttons on the official channel', async () => {
    await visit();
    expect((await sweep()).asked).toBe(1);
    expect(sent[0]?.buttons).toEqual(['Ótimo', 'Bom', 'Poderia melhorar']);
    expect((await sweep()).asked).toBe(0);
    expect((await ledger(ScheduledMessageKind.satisfaction_survey)).map((r) => r.state)).toEqual([
      ScheduledMessageState.sent,
    ]);
  });

  it('on the QR code connection the options go as numbers in the text', async () => {
    await visit({ kind: 'qr_gateway' });
    await sweep();
    expect(sent[0]?.buttons).toBeUndefined();
    expect(sent[0]?.text).toContain('1 Ótimo');
  });

  it('outside the 24 h window nothing goes, even with a marketing opt-in (the template is a draft)', async () => {
    await visit({ windowOpen: false, marketing: true });
    expect((await sweep()).asked).toBe(0);
    expect(sent).toEqual([]);
    expect(channel.sendTemplate).not.toHaveBeenCalled();
    expect((await ledger(ScheduledMessageKind.satisfaction_survey)).map((r) => r.state)).toEqual([
      ScheduledMessageState.cancelled,
    ]);
  });

  it('is off unless the owner turned it on', async () => {
    await inTenant((tx) =>
      tx.featureSetting.update({
        where: { tenantId_feature: { tenantId, feature: Feature.satisfactionSurvey } },
        data: { enabled: false },
      }),
    );
    await visit();
    expect((await sweep()).asked).toBe(0);
  });
});

describe('after the answer (H-134)', () => {
  it('"Poderia melhorar" gets thanks and the link, and the professional is told privately', async () => {
    await enableReview();
    const ids = await visit({ marketing: true });
    await answer(ids, SatisfactionScore.poor);
    expect((await sweep()).answered).toBe(1);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId, reason: NotifyReason.unhappyVisit }),
    );
    expect(sent.at(-1)?.text).toContain(LINK);
    expect(sent.at(-1)?.text).toContain('Vou repassar');
    expect(await ledger(ScheduledMessageKind.review_request)).toHaveLength(1);
    expect((await sweep()).answered).toBe(0);
  });

  it('"Bom" and "Ótimo" get the link too: it never depends on the score (H-189)', async () => {
    await enableReview();
    const good = await visit({ marketing: true });
    await answer(good, SatisfactionScore.good);
    const great = await visit({ marketing: true });
    await answer(great, SatisfactionScore.great);
    expect((await sweep()).answered).toBe(2);
    expect(sent.filter((m) => m.text.includes(LINK))).toHaveLength(2);
    expect(notify).not.toHaveBeenCalled();
  });

  it('"Ótimo" gets the review link once; within 90 days a second "Ótimo" only gets thanks', async () => {
    await enableReview();
    const first = await visit({ marketing: true });
    await answer(first, SatisfactionScore.great);
    await sweep();
    expect(sent.at(-1)?.text).toContain(LINK);
    const second = await inTenant(async (tx) => {
      const old = await tx.appointment.findUniqueOrThrow({ where: { id: first.appointmentId } });
      const { contactId, professionalId, serviceId, status } = old;
      const startsAt = new Date(NOW.getTime() - 2 * HOUR_MS);
      const again = await tx.appointment.create({
        data: { tenantId, contactId, professionalId, serviceId, status, startsAt, endsAt: NOW },
      });
      return { contactId: first.contactId, appointmentId: again.id };
    });
    await answer(second, SatisfactionScore.great);
    const later = new Date(NOW.getTime() + 10 * MS_PER_DAY);
    await inTenant((tx) => tx.conversation.updateMany({ data: { windowExpiresAt: later } }));
    expect((await sweep(new Date(later.getTime() - HOUR_MS))).answered).toBe(1);
    expect(sent.at(-1)?.text).toContain('Obrigado');
    expect(sent.filter((m) => m.text.includes(LINK))).toHaveLength(1);
    expect(await ledger(ScheduledMessageKind.review_request)).toHaveLength(1);
  });

  it('without the agreement to return messages, the answer gets thanks only (H-269)', async () => {
    await enableReview();
    await answer(await visit(), SatisfactionScore.great);
    expect((await sweep()).answered).toBe(1);
    expect(sent.at(-1)?.text).toContain('Obrigado');
    expect(sent.at(-1)?.text).not.toContain(LINK);
  });

  it('without the review switch, every answer gets thanks only', async () => {
    for (const score of [SatisfactionScore.good, SatisfactionScore.great]) {
      await answer(await visit({ marketing: true }), score);
    }
    expect((await sweep()).answered).toBe(2);
    expect(sent.filter((m) => m.text.includes(LINK))).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('with the survey on, the review sweep leaves an open question alone, then asks who never answered', async () => {
    await enableReview();
    await visit({ marketing: true });
    await sweep();
    expect(await sweepReviewRequests({ ...deps, onlyTenantId: tenantId })).toBe(0);
    const later = new Date(NOW.getTime() + 49 * HOUR_MS);
    await inTenant((tx) =>
      tx.conversation.updateMany({
        data: { windowExpiresAt: new Date(later.getTime() + HOUR_MS) },
      }),
    );
    const review = { ...deps, now: later, onlyTenantId: tenantId };
    expect(await sweepReviewRequests(review)).toBe(1);
    expect(sent.at(-1)?.text).toContain(LINK);
  });

  it('with the survey on, the review sweep skips an appointment that was answered', async () => {
    await enableReview();
    await answer(await visit({ marketing: true }), SatisfactionScore.good);
    expect(await sweepReviewRequests({ ...deps, onlyTenantId: tenantId })).toBe(0);
  });
});
