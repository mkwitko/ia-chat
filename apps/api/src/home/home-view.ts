import { attendedLabel, Feature, MS_PER_DAY, withPeople as peopleLabel } from '@app/core';
import {
  activeConversations,
  AppointmentStatus,
  endingPackages,
  featureEnabledIn,
  localDayRange,
  MIN_SAMPLE,
  PipelineStage,
  recoveredMoney,
  tenantFeeCents,
  type Tx,
  worthACall,
} from '@app/db';
import { InboxState, listConversations } from '../conversations/view.ts';
import { listCustomers } from '../customers/customers-view.ts';
import { monthRange, type Range } from '../period.ts';
import { pendingCount } from '../setup/unanswered-routes.ts';
import { unhappyVisits } from './unhappy.ts';

// Spec 10, "Início": the month in four real counts, then what needs the owner, each with a place
// to act. Everything is counted from rows; nothing is estimated.

const SHOWN = 5;
const CONFIRM_DAYS = 2;
const RECOVERY_DAYS = 30;
const LIVE = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];
const NEEDS_YOU: readonly InboxState[] = [InboxState.awaitingApproval, InboxState.needsYou];
const withPeople = { contact: { select: { name: true, phoneE164: true } }, service: true } as const;

interface AppointmentRow {
  id: string;
  startsAt: Date;
  status: AppointmentStatus;
  contactId: string;
  attendeeName: string | null;
  people: number;
  contact: { name: string | null; phoneE164: string | null };
  service: { name: string };
}

const appointmentItem = (row: AppointmentRow) => ({
  id: row.id,
  startsAt: row.startsAt,
  status: row.status,
  contactId: row.contactId,
  patientName: attendedLabel({
    contact: row.contact.name ?? row.contact.phoneE164,
    attendee: row.attendeeName,
  }),
  serviceName: peopleLabel(row.service.name, row.people),
});

/**
 * Contacts, conversations, bookings and cancellations of the month (a cancellation counts when it
 * was made). `conversations` is Resultados' "Conversas": one noun, one number.
 */
async function monthCounts(tx: Tx, month: Range) {
  const inMonth = { gte: month.start, lt: month.end };
  const [contacts, conversations, booked, cancelled] = await Promise.all([
    tx.contact.count({ where: { createdAt: inMonth } }),
    activeConversations(tx, month),
    tx.appointment.count({
      where: { createdAt: inMonth, status: { not: AppointmentStatus.cancelled } },
    }),
    tx.appointment.count({ where: { status: AppointmentStatus.cancelled, updatedAt: inMonth } }),
  ]);
  return { contacts, conversations, booked, cancelled };
}

async function appointmentLists(tx: Tx, { now, day }: { now: Date; day: Range }) {
  const confirmUntil = new Date(now.getTime() + CONFIRM_DAYS * MS_PER_DAY);
  const [today, toConfirm, toMark, confirmByPhone] = await Promise.all([
    tx.appointment.findMany({
      where: { status: { in: LIVE }, startsAt: { gte: day.start, lt: day.end } },
      include: withPeople,
      orderBy: { startsAt: 'asc' },
    }),
    tx.appointment.findMany({
      where: { status: AppointmentStatus.scheduled, startsAt: { gt: now, lt: confirmUntil } },
      include: withPeople,
      orderBy: { startsAt: 'asc' },
      take: SHOWN,
    }),
    tx.appointment.findMany({
      where: { status: { in: LIVE }, startsAt: { lt: now } },
      include: withPeople,
      orderBy: { startsAt: 'desc' },
      take: SHOWN,
    }),
    // H-132: "Vale confirmar por telefone"; reading the risk never changes an appointment.
    worthACall(tx, now),
  ]);
  return {
    today: today.map(appointmentItem),
    toConfirm: toConfirm.map(appointmentItem),
    toMark: toMark.map(appointmentItem),
    confirmByPhone,
  };
}

/** "Não agendou" contacts, and the ones still worth a message: not opted out, active in 30 days. */
async function notBookedSummary(tx: Tx, now: Date) {
  const notBooked = await listCustomers(tx, {
    q: '',
    stage: PipelineStage.not_booked,
    crm: false,
    now,
  });
  const since = now.getTime() - RECOVERY_DAYS * MS_PER_DAY;
  const recoverable = notBooked.filter(
    (item) => !item.optedOut && (item.lastContactAt?.getTime() ?? 0) >= since,
  );
  return {
    count: notBooked.length,
    recoverable: recoverable.length,
    items: recoverable.slice(0, SHOWN),
  };
}

/** Packages near the end (H-56: Pro) and the "Poderia melhorar" answers (H-134). */
async function clientNotices(tx: Tx, { tenantId, now }: { tenantId: string; now: Date }) {
  const packagesOn = await featureEnabledIn(tx, tenantId, Feature.packageBalance);
  return {
    ending: packagesOn ? await endingPackages(tx, now) : [],
    unhappy: await unhappyVisits(tx, now),
  };
}

export async function readHome(tx: Tx, { tenantId, now }: { tenantId: string; now: Date }) {
  const { timezone, firstBookingSeenAt } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true, firstBookingSeenAt: true },
  });
  const month = monthRange(now, timezone);
  const [conversations, counts, lists, unanswered, notBooked, recovered, feeCents] =
    await Promise.all([
      listConversations(tx),
      monthCounts(tx, month),
      appointmentLists(tx, { now, day: localDayRange(now, timezone) }),
      pendingCount(tx),
      notBookedSummary(tx, now),
      recoveredMoney(tx, { range: month, timezone }),
      tenantFeeCents(tx, tenantId),
    ]);
  const { ending, unhappy } = await clientNotices(tx, { tenantId, now });
  const waiting = conversations.filter((item) => NEEDS_YOU.includes(item.state));
  return {
    timezone,
    month: { ...counts, awaiting: waiting.length },
    recovered: { ...recovered, feeCents, minSample: MIN_SAMPLE },
    attention: {
      conversations: waiting.slice(0, SHOWN),
      drafts: waiting.filter((item) => item.state === InboxState.awaitingApproval).length,
      unanswered,
      toMark: lists.toMark,
      endingPackages: ending,
      unhappy,
    },
    today: lists.today,
    toConfirm: lists.toConfirm,
    confirmByPhone: lists.confirmByPhone,
    notBooked,
    firstBookingSeen: firstBookingSeenAt !== null,
  };
}
