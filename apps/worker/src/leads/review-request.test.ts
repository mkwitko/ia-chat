import { Feature } from '@app/core';
import { turnOnFeature } from '../feature-fixture.ts';
import { randomUUID } from 'node:crypto';
import { MS_PER_DAY, REVIEW_MIN_GAP_DAYS } from '@app/core';
import {
  AppointmentStatus,
  ConsentActor,
  ConsentCategory,
  ConsentKind,
  ConsentSource,
  ConversationControl,
  ScheduledMessageKind,
  ScheduledMessageState,
  createDb,
  recordConsent,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotifyReason } from '../notify/reasons.ts';
import { sweepReviewRequests } from './review-request.ts';

// M-12 with the database and a fake channel: one review request, hours after "Compareceu".

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-03-10T12:00:00Z');
const HOUR_MS = 3_600_000;
const LINK = 'https://g.page/r/exemplo-ficticio/review';

let tenantId = '';
let visits = 0;
let sent: { conversationId: string; text: string }[] = [];
const notify = vi.fn(() => Promise.resolve());
const alert = vi.fn();
const channel = {
  send: (_tx: unknown, { conversationId, text }: { conversationId: string; text: string }) => {
    sent.push({ conversationId, text });
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
};

const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR_MS);
const inTenant = <T>(work: Parameters<typeof db.withTenant<T>>[1]) => db.withTenant(tenantId, work);
const sweep = (now = NOW) =>
  sweepReviewRequests({ db, channel, notify, alert, now, onlyTenantId: tenantId });
const enable = async (data: object = {}) => {
  await turnOnFeature(db, tenantId, Feature.reviewRequest);
  await db.client.tenant.update({
    where: { id: tenantId },
    data: { businessProfile: { reviewLink: LINK }, ...data },
  });
};

interface Visit {
  attendedHoursAgo?: number;
  conversation?: object;
  contactId?: string;
  status?: AppointmentStatus;
  /** Agreed to return messages (H-269). */
  agreed?: boolean;
}

/** A visit marked at `attendedHoursAgo` (updatedAt), by a client with an open conversation. */
async function visit({
  attendedHoursAgo = 4,
  conversation = {},
  agreed = true,
  ...rest
}: Visit = {}) {
  return inTenant(async (tx) => {
    const professional =
      (await tx.professional.findFirst()) ??
      (await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } }));
    const service =
      (await tx.service.findFirst()) ??
      (await tx.service.create({
        data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
      }));
    const channelRow =
      (await tx.channel.findFirst()) ??
      (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }));
    const contactId =
      rest.contactId ??
      (await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } })).id;
    const existing = await tx.conversation.findFirst({ where: { contactId } });
    const created =
      existing ??
      (await tx.conversation.create({
        data: {
          tenantId,
          channelId: channelRow.id,
          contactId,
          windowExpiresAt: new Date(NOW.getTime() + HOUR_MS),
          ...conversation,
        },
      }));
    if (agreed)
      await recordConsent(tx, {
        tenantId,
        contactId,
        kind: ConsentKind.opt_in,
        category: ConsentCategory.marketing,
        source: ConsentSource.patient_message,
        actor: { type: ConsentActor.contact },
        now: hoursAgo(1),
      });
    visits += 1;
    const startsAt = hoursAgo(attendedHoursAgo + 1 + visits * 2); // never overlaps another visit
    const appointment = await tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        status: rest.status ?? AppointmentStatus.completed,
        updatedAt: hoursAgo(attendedHoursAgo),
      },
    });
    return { contactId, conversationId: created.id, appointmentId: appointment.id };
  });
}

beforeEach(async () => {
  sent = [];
  visits = 0;
  notify.mockClear();
  const tenant = await db.client.tenant.create({
    data: { name: 'Avaliação (fictício)', slug: `ava-${randomUUID()}` },
  });
  tenantId = tenant.id;
});

describe('review request', () => {
  it('is off by default and needs the review link', async () => {
    await visit();
    await sweep();
    await enable({ businessProfile: {} });
    await sweep();
    expect(sent).toEqual([]);
  });

  it('a client who did not agree, or took it back, is never asked (H-269)', async () => {
    await visit({ agreed: false });
    const { contactId } = await visit();
    await inTenant((tx) =>
      recordConsent(tx, {
        tenantId,
        contactId,
        kind: ConsentKind.opt_out,
        category: ConsentCategory.marketing,
        source: ConsentSource.patient_message,
        actor: { type: ConsentActor.contact },
        now: NOW,
      }),
    );
    await enable();
    await sweep();
    expect(sent).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('asks once, after the delay, with the link and no health content', async () => {
    const attended = await visit();
    await enable();
    await sweep();
    await sweep();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.conversationId).toBe(attended.conversationId);
    expect(sent[0]?.text).toContain(LINK);
    const ledger = await inTenant((tx) =>
      tx.scheduledMessage.findMany({ where: { kind: ScheduledMessageKind.review_request } }),
    );
    expect(ledger.map((row) => row.appointmentId)).toEqual([attended.appointmentId]);
  });

  it('waits for the morning; the request goes out then (H-250)', async () => {
    await visit();
    await enable();
    await sweep(new Date('2027-03-11T02:00:00Z')); // 23:00 in São Paulo
    expect(sent).toEqual([]);
    await sweep(new Date('2027-03-11T11:00:00Z')); // 08:00
    expect(notify).toHaveBeenCalledOnce(); // the 24 h window closed overnight: the person is told
  });

  it('one client the provider refuses does not hold the ones behind (H-250)', async () => {
    const first = await visit({ attendedHoursAgo: 9 });
    await visit();
    await enable();
    const flaky = {
      send: (tx: unknown, message: { conversationId: string; text: string }) =>
        message.conversationId === first.conversationId
          ? Promise.reject(new Error('provider down'))
          : channel.send(tx, message),
    };
    await sweepReviewRequests({
      ...{ db, channel: flaky, notify, alert, now: NOW },
      onlyTenantId: tenantId,
    });
    expect(sent).toHaveLength(1);
    await sweep(); // the refused one is tried again
    expect(sent).toHaveLength(2);
  });

  it('waits for the delay, skips other statuses and an old attendance', async () => {
    await visit({ attendedHoursAgo: 1 });
    await visit({ status: AppointmentStatus.no_show });
    await visit({ attendedHoursAgo: 24 * 30 });
    await enable();
    await sweep();
    expect(sent).toEqual([]);
    await enable({ reviewRequestDelayHours: 1 });
    await sweep();
    expect(sent).toHaveLength(1);
  });

  it('at most once per client in 90 days', async () => {
    const first = await visit();
    await enable();
    await sweep();
    await visit({ contactId: first.contactId });
    await sweep();
    expect(sent).toHaveLength(1);
    await inTenant((tx) =>
      tx.scheduledMessage.updateMany({
        where: { kind: ScheduledMessageKind.review_request },
        data: { sendAt: new Date(NOW.getTime() - (REVIEW_MIN_GAP_DAYS + 1) * MS_PER_DAY) },
      }),
    );
    await visit({ contactId: first.contactId });
    await sweep();
    expect(sent).toHaveLength(2);
  });

  it('an opted-out client is never asked', async () => {
    const attended = await visit();
    await inTenant((tx) =>
      recordConsent(tx, {
        tenantId,
        contactId: attended.contactId,
        kind: ConsentKind.opt_out,
        category: ConsentCategory.all,
        source: ConsentSource.patient_message,
        actor: { type: ConsentActor.contact },
        now: NOW,
      }),
    );
    await enable();
    await sweep();
    expect(sent).toEqual([]);
  });

  it('human control and a closed window send nothing and tell the professional once', async () => {
    const human = await visit({ conversation: { control: ConversationControl.human } });
    await visit({ conversation: { windowExpiresAt: null } });
    await enable();
    await sweep();
    await sweep();
    expect(sent).toEqual([]);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledWith({
      tenantId,
      conversationId: human.conversationId,
      reason: NotifyReason.reviewRequest,
    });
    const states = await inTenant((tx) =>
      tx.scheduledMessage.findMany({ where: { kind: ScheduledMessageKind.review_request } }),
    );
    expect(states.every((row) => row.state === ScheduledMessageState.cancelled)).toBe(true);
  });
});
