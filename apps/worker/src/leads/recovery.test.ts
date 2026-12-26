import { randomUUID } from 'node:crypto';
import { Feature, MS_PER_DAY, OPT_OUT_LINE, RecoveryReason } from '@app/core';
import {
  AppointmentStatus,
  JourneyEventKind,
  JourneySource,
  JourneyStage,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  PackageEntryReason,
  ScheduledMessageKind,
  ScheduledMessageState,
  createDb,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { turnOnFeature } from '../feature-fixture.ts';
import { sweepLeadFollowUps } from './lead-follow-up.ts';

// JOR-05 (H-130): the message follows where the client stopped (journey stage and agenda), with
// the text the owner approved for that reason; one per reason and contact every 90 days, never
// two unanswered; outside the 24 h window the professional is told instead.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-03-10T12:00:00Z');
const DAYS_QUIET = 3;
const HOUR_MS = 3_600_000;
const WINDOW_FOR_TEST_DAYS = 30;
const TEXTS = {
  [RecoveryReason.askedPrice]: 'Texto de preço (fictício).',
  [RecoveryReason.slotsNotChosen]: 'Texto de horários (fictício).',
  [RecoveryReason.noShow]: 'Texto de falta (fictício).',
  [RecoveryReason.packageFinished]: 'Texto de pacote (fictício).',
  [RecoveryReason.cancelled]: 'Texto de cancelamento (fictício).',
};

let tenantId = '';
let sent: { conversationId: string; text: string }[] = [];
const notify = vi.fn(() => Promise.resolve());
const channel = {
  send: (_tx: unknown, { conversationId, text }: { conversationId: string; text: string }) => {
    sent.push({ conversationId, text });
    return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
  },
};

/** The owner's texts sent, without the system's line on how to stop (H-269). */
const ownTexts = () => sent.map((one) => one.text.replace(`\n\n${OPT_OUT_LINE}`, ''));
const daysAgo = (days: number, now = NOW) => new Date(now.getTime() - days * MS_PER_DAY);
const inTenant = <T>(work: Parameters<typeof db.withTenant<T>>[1]) => db.withTenant(tenantId, work);
const sweep = (now = NOW) =>
  sweepLeadFollowUps({ db, channel, notify, alert: vi.fn(), now, onlyTenantId: tenantId });

interface Quiet {
  stage: JourneyStage;
  now?: Date;
  windowOpen?: boolean;
}

async function quiet({ stage, now = NOW, windowOpen = true }: Quiet) {
  return inTenant(async (tx) => {
    const channelRow =
      (await tx.channel.findFirst()) ??
      (await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }));
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const conversation = await tx.conversation.create({
      data: {
        tenantId,
        channelId: channelRow.id,
        contactId: contact.id,
        lastMessageAt: daysAgo(DAYS_QUIET, now),
        journeyStage: stage,
        journeyStageAt: daysAgo(DAYS_QUIET, now),
        windowExpiresAt: new Date(now.getTime() + (windowOpen ? MS_PER_DAY : -MS_PER_DAY)),
      },
    });
    return { contactId: contact.id, conversationId: conversation.id, channelId: channelRow.id };
  });
}
type Target = Awaited<ReturnType<typeof quiet>>;

/** The client writes back, then goes quiet again at `stage`. */
const replies = (target: Target, { stage, at }: { stage: JourneyStage; at: Date }) =>
  inTenant(async (tx) => {
    await tx.message.create({
      data: {
        tenantId,
        conversationId: target.conversationId,
        channelId: target.channelId,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        type: MessageType.text,
        status: MessageStatus.received,
        createdAt: at,
      },
    });
    await tx.conversation.update({
      where: { id: target.conversationId },
      // The window is kept open: the test is about frequency, not the 24 h rule.
      data: {
        journeyStage: stage,
        journeyStageAt: at,
        lastMessageAt: at,
        windowExpiresAt: new Date(at.getTime() + WINDOW_FOR_TEST_DAYS * MS_PER_DAY),
      },
    });
  });

async function appointment(contactId: string, data: { status: AppointmentStatus; days: number }) {
  return inTenant(async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const startsAt = daysAgo(data.days);
    return tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + HOUR_MS),
        status: data.status,
      },
    });
  });
}

const ledger = () =>
  inTenant((tx) =>
    tx.scheduledMessage.findMany({
      where: { kind: ScheduledMessageKind.recovery },
      orderBy: { sendAt: 'asc' },
    }),
  );

beforeEach(async () => {
  sent = [];
  notify.mockClear();
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Retomada (fictício)',
      slug: `rec-${randomUUID()}`,
      recoveryTexts: TEXTS,
    },
  });
  tenantId = tenant.id;
  await turnOnFeature(db, tenantId, Feature.leadFollowUp);
});

describe('reason by journey stage', () => {
  it('a client who saw slots and chose none gets that text', async () => {
    const target = await quiet({ stage: JourneyStage.slots_offered });
    await sweep();
    expect(sent).toEqual([
      {
        conversationId: target.conversationId,
        text: `${TEXTS[RecoveryReason.slotsNotChosen]}\n\n${OPT_OUT_LINE}`,
      },
    ]);
    const [row] = await ledger();
    expect(row?.recoveryReason).toBe(RecoveryReason.slotsNotChosen);
  });

  it('a no-show reads its own text; a cancel its own', async () => {
    const missed = await quiet({ stage: JourneyStage.service_clarified });
    const cancelled = await quiet({ stage: JourneyStage.service_clarified });
    for (const [target, kind] of [
      [missed, JourneyEventKind.no_show],
      [cancelled, JourneyEventKind.cancelled],
    ] as const)
      await inTenant((tx) =>
        tx.journeyEvent.create({
          data: { tenantId, contactId: target.contactId, kind, source: JourneySource.system },
        }),
      );
    await sweep();
    const byText = (a: string, b: string) => a.localeCompare(b);
    expect(ownTexts().toSorted(byText)).toEqual(
      [TEXTS[RecoveryReason.noShow], TEXTS[RecoveryReason.cancelled]].toSorted(byText),
    );
  });

  it('a finished package after the last visit', async () => {
    const target = await quiet({ stage: JourneyStage.attended });
    await appointment(target.contactId, { status: AppointmentStatus.completed, days: DAYS_QUIET });
    await inTenant(async (tx) => {
      const bought = await tx.clientPackage.create({
        data: {
          tenantId,
          contactId: target.contactId,
          name: 'Pacote (fictício)',
          sessions: 1,
          priceCents: 10_000,
          purchasedOn: daysAgo(30),
        },
      });
      await tx.packageEntry.create({
        data: { tenantId, packageId: bought.id, delta: 1, reason: PackageEntryReason.attended },
      });
    });
    await sweep();
    expect(ownTexts()).toEqual([TEXTS[RecoveryReason.packageFinished]]);
  });

  it('nothing for a booking ahead or a reason without an approved text', async () => {
    const ahead = await quiet({ stage: JourneyStage.slots_offered });
    await appointment(ahead.contactId, { status: AppointmentStatus.scheduled, days: -2 });
    await quiet({ stage: JourneyStage.booking_started });
    await sweep();
    expect(sent).toEqual([]);
  });
});

describe('frequency (H-130)', () => {
  it('one per reason and contact every 90 days', async () => {
    const target = await quiet({ stage: JourneyStage.interest });
    await sweep();
    const tenDays = daysAgo(-10);
    await replies(target, { stage: JourneyStage.interest, at: daysAgo(DAYS_QUIET, tenDays) });
    await sweep(tenDays);
    expect(sent).toHaveLength(1);
    const later = daysAgo(-95);
    await replies(target, { stage: JourneyStage.interest, at: daysAgo(DAYS_QUIET, later) });
    await sweep(later);
    expect(ownTexts()).toEqual([
      TEXTS[RecoveryReason.askedPrice],
      TEXTS[RecoveryReason.askedPrice],
    ]);
  });

  it('never a second recovery while the first is unanswered', async () => {
    const target = await quiet({ stage: JourneyStage.interest });
    await sweep();
    const tenDays = daysAgo(-10);
    await inTenant((tx) =>
      tx.conversation.update({
        where: { id: target.conversationId },
        data: { journeyStage: JourneyStage.slots_offered, journeyStageAt: daysAgo(4, tenDays) },
      }),
    );
    await sweep(tenDays);
    expect(sent).toHaveLength(1);
    await replies(target, { stage: JourneyStage.slots_offered, at: daysAgo(DAYS_QUIET, tenDays) });
    await sweep(tenDays);
    expect(sent.at(-1)?.text).toContain(TEXTS[RecoveryReason.slotsNotChosen]);
  });
});

describe('outside the 24 h window', () => {
  it('nothing goes out; the professional is told, once', async () => {
    await quiet({ stage: JourneyStage.slots_offered, windowOpen: false });
    await sweep();
    await sweep();
    expect(sent).toEqual([]);
    expect(notify).toHaveBeenCalledTimes(1);
    const [row] = await ledger();
    expect(row?.state).toBe(ScheduledMessageState.cancelled);
  });
});
