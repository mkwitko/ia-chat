import { checkSetup } from '@app/core';
import {
  CalendarStatus,
  type ChannelStatus,
  ConversationControl,
  ControlReason,
  MessageDirection,
  TurnState,
  type PaymentAccountStatus,
  type Tx,
} from '@app/db';
import { setupSnapshot } from '../setup/setup-snapshot.ts';

// H-209 (21/12/2026): operational numbers per client for the operator's debugging table. Counts and
// timestamps only, never message content (RN-38).

const MS_PER_DAY = 86_400_000;
const WEEK_DAYS = 7;

export interface ClientOps {
  /** State of the first channel, or null when the client has none. */
  channelStatus: ChannelStatus | null;
  /** Last message the patients sent (ISO), or null. */
  lastInboundAt: string | null;
  /** Last message in any conversation (ISO), or null. */
  lastActivityAt: string | null;
  conversations7d: number;
  conversationsTotal: number;
  /** Conversations now under human control, split by why. */
  humanTotal: number;
  humanOwnerEcho: number;
  humanHandoff: number;
  handoffs7d: number;
  failedTurns24h: number;
  diagnosisFindings: number;
  calendarConnected: boolean;
  paymentAccount: PaymentAccountStatus | null;
  setupIssues: number;
}

const HANDOFF_REASONS: string[] = [ControlReason.agentHandoff, ControlReason.safety];

const ago = (now: Date, days: number) => new Date(now.getTime() - days * MS_PER_DAY);

/** One tenant, inside its own withTenant. ponytail: ~15 small queries per client; fine for tens. */
export async function readOps(tx: Tx, tenantId: string, now: Date): Promise<ClientOps> {
  const [talk, health] = await Promise.all([readTalk(tx, now), readHealth(tx, tenantId, now)]);
  return { ...talk, ...health };
}

async function readTalk(tx: Tx, now: Date) {
  const week = ago(now, WEEK_DAYS);
  const [channel, inbound, last, total, week7, humans, handoffs7d] = await Promise.all([
    tx.channel.findFirst({ orderBy: { createdAt: 'asc' }, select: { status: true } }),
    tx.message.aggregate({
      where: { direction: MessageDirection.inbound, imported: false },
      _max: { createdAt: true },
    }),
    tx.conversation.aggregate({ _max: { lastMessageAt: true } }),
    tx.conversation.count(),
    tx.conversation.count({ where: { lastMessageAt: { gte: week } } }),
    tx.conversation.groupBy({
      by: ['controlReason'],
      where: { control: ConversationControl.human },
      _count: true,
    }),
    tx.conversation.count({
      where: { controlChangedAt: { gte: week }, controlReason: { in: HANDOFF_REASONS } },
    }),
  ]);
  const by = (reasons: string[]) =>
    humans
      .filter((h) => h.controlReason !== null && reasons.includes(h.controlReason))
      .reduce((sum, h) => sum + h._count, 0);
  return {
    channelStatus: channel?.status ?? null,
    lastInboundAt: inbound._max.createdAt?.toISOString() ?? null,
    lastActivityAt: last._max.lastMessageAt?.toISOString() ?? null,
    conversations7d: week7,
    conversationsTotal: total,
    humanTotal: humans.reduce((sum, h) => sum + h._count, 0),
    humanOwnerEcho: by([ControlReason.ownerEcho]),
    humanHandoff: by(HANDOFF_REASONS),
    handoffs7d,
  };
}

async function readHealth(tx: Tx, tenantId: string, now: Date) {
  const [failed, findings, calendars, payment, snapshot] = await Promise.all([
    tx.turn.count({ where: { state: TurnState.failed, startedAt: { gte: ago(now, 1) } } }),
    tx.diagnosis.count({ where: { resolvedAt: null } }),
    tx.calendarIntegration.count({ where: { status: CalendarStatus.connected } }),
    tx.paymentAccount.findFirst({ select: { status: true } }),
    setupSnapshot(tx, tenantId),
  ]);
  return {
    failedTurns24h: failed,
    diagnosisFindings: findings,
    calendarConnected: calendars > 0,
    paymentAccount: payment?.status ?? null,
    setupIssues: checkSetup(snapshot).length,
  };
}
