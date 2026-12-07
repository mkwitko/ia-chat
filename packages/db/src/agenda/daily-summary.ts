import {
  AppointmentStatus,
  ConversationControl,
  PaymentStatus,
  SessionChargeStatus,
} from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import { localDayRange } from './day.ts';

// H-108: what the professional's morning summary counts. Numbers and times only, never a name.

export interface DailySummaryData {
  /** Local date, `YYYY-MM-DD`; the link opens the agenda on that day. */
  day: string;
  /** Start of each live appointment of today, earliest first. */
  today: Date[];
  /** Pix deposits and session charges waiting for "Recebi". */
  toConfirm: number;
  /** Conversations in the professional's hands with something unread. */
  waiting: number;
  /** Yesterday's appointments still without "Compareceu" or "Faltou". */
  toMark: number;
}

const OPEN = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

export async function dailySummaryData(
  tx: Tx,
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<DailySummaryData> {
  const { timezone } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const today = localDayRange(now, timezone);
  const yesterday = localDayRange(now, timezone, -1);
  const [starts, deposits, charges, waiting, toMark] = await Promise.all([
    tx.appointment.findMany({
      where: {
        status: { not: AppointmentStatus.cancelled },
        startsAt: { gte: today.start, lt: today.end },
      },
      orderBy: { startsAt: 'asc' },
      select: { startsAt: true },
    }),
    tx.payment.count({ where: { status: PaymentStatus.pending, appointmentId: { not: null } } }),
    tx.sessionCharge.count({ where: { status: SessionChargeStatus.pending } }),
    tx.conversation.count({
      where: { control: ConversationControl.human, unreadCount: { gt: 0 } },
    }),
    tx.appointment.count({
      where: { status: { in: OPEN }, startsAt: { gte: yesterday.start, lt: yesterday.end } },
    }),
  ]);
  return {
    day: today.day,
    today: starts.map((row) => row.startsAt),
    toConfirm: deposits + charges,
    waiting,
    toMark,
  };
}
