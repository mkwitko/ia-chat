import { Feature, localParts, zonedToUtc } from '@app/core';
import {
  AppointmentCreator,
  featureEnabledIn,
  localDayRange,
  MessageAuthor,
  MessageDirection,
  MIN_SAMPLE,
  readDigest,
  recoveredMoney,
  tenantFeeCents,
  type Tx,
} from '@app/db';
import type { WeeklyReport } from './weekly-text.ts';

const WEEK_DAYS = 7;
const ANSWERED_BY = [MessageAuthor.ai, MessageAuthor.human];

/** Conversations the assistant or the team answered in the period (imported history left out). */
function answeredConversations(tx: Tx, createdAt: { gte: Date; lt: Date }) {
  return tx.message.findMany({
    where: {
      direction: MessageDirection.outbound,
      author: { in: ANSWERED_BY },
      imported: false,
      createdAt,
    },
    distinct: ['conversationId'],
    select: { conversationId: true },
  });
}

/**
 * VEN-02: the money from the local first day of the month the week ended in up to the week's
 * end, and the plan's monthly fee to set against it.
 */
async function monthAgainstFee(
  tx: Tx,
  { tenantId, lastDay, range, timezone }: MonthInput,
): Promise<Pick<WeeklyReport, 'monthCount' | 'monthValueCents' | 'feeCents'>> {
  const { year, month } = localParts(lastDay, timezone);
  const start = zonedToUtc({ year, month, day: 1 }, 0, timezone);
  const [money, feeCents] = await Promise.all([
    recoveredMoney(tx, { range: { start, end: range.end }, timezone }),
    tenantFeeCents(tx, tenantId),
  ]);
  return { monthCount: money.count, monthValueCents: money.valueCents, feeCents };
}

interface MonthInput {
  tenantId: string;
  lastDay: Date;
  range: { start: Date; end: Date };
  timezone: string;
}

/**
 * Research 09 #2: the seven local days before today (run on Monday: last Monday to Sunday).
 * Null when the owner turned the report off. Counts only; nothing about who.
 */
export async function readWeeklyReport(
  tx: Tx,
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<WeeklyReport | null> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true, weeklyReport: true },
  });
  if (!tenant.weeklyReport) return null;
  const { timezone } = tenant;
  const first = localDayRange(now, timezone, -WEEK_DAYS);
  const last = localDayRange(now, timezone, -1);
  const range = { start: first.start, end: last.end };
  const created = { gte: range.start, lt: range.end };
  const [answered, booked, money, unanswered, withRecovered, month, digest] = await Promise.all([
    answeredConversations(tx, created),
    tx.appointment.count({ where: { createdBy: AppointmentCreator.ai, createdAt: created } }),
    recoveredMoney(tx, { range, timezone }),
    tx.knowledgeItem.count({ where: { active: true, answer: null } }),
    featureEnabledIn(tx, tenantId, Feature.recoveredReport),
    monthAgainstFee(tx, { tenantId, lastDay: last.start, range, timezone }),
    readDigest(tx, { range, now, timezone }),
  ]);
  return {
    from: first.day,
    to: last.day,
    answered: answered.length,
    booked,
    attended: money.count,
    valueCents: money.valueCents,
    withRecovered,
    unanswered,
    minSample: MIN_SAMPLE,
    ...month,
    digest,
  };
}
