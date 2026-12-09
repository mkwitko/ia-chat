import {
  Autonomy,
  CONTROL_CHANGED_ACTION,
  ControlReason,
  ConversationControl,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  TurnState,
  type Tx,
} from '@app/db';
import { toolMetrics } from './collect-tools.ts';
import { overPeriods, type Range } from './periods.ts';
import type { Compared, Rate } from './rates.ts';
import { MAX_TURNS_READ, SLOW_REPLY_MS, STUCK_MS, MS_PER_HOUR } from './thresholds.ts';
import type { Metrics } from './types.ts';

// H-175: reads one tenant's counts. Every query runs inside the caller's withTenant; nothing here
// selects text, names or ids of patients.

type Count = (range: Range) => Promise<Rate>;

const HANDOFF_REASONS = [ControlReason.agentHandoff, ControlReason.safety];
const SENT_BY_US: MessageAuthor[] = [MessageAuthor.ai, MessageAuthor.human];
const ANSWERED_TURNS: TurnState[] = [TurnState.sent, TurnState.draft];

const compare = (now: Date, count: Count): Promise<Compared> => overPeriods(now, count);

const handoffCount: (tx: Tx) => Count = (tx) => async (range) => {
  const [bad, total] = await Promise.all([
    tx.auditLog.count({
      where: {
        action: CONTROL_CHANGED_ACTION,
        createdAt: range,
        AND: [
          { after: { path: ['control'], equals: ConversationControl.human } },
          {
            OR: HANDOFF_REASONS.map((reason) => ({ after: { path: ['reason'], equals: reason } })),
          },
        ],
      },
    }),
    tx.turn.count({ where: { startedAt: range } }),
  ]);
  return { bad, total };
};

const sendCount: (tx: Tx) => Count = (tx) => async (range) => {
  const where = {
    direction: MessageDirection.outbound,
    author: { in: SENT_BY_US },
    imported: false,
    sentFromPhone: false,
    createdAt: range,
  };
  const [bad, total] = await Promise.all([
    tx.message.count({ where: { ...where, status: MessageStatus.failed } }),
    tx.message.count({ where }),
  ]);
  return { bad, total };
};

// ponytail: reads the two dates of each answered turn (capped); a SQL count when a tenant passes
// thousands of replies in a week.
const slowCount: (tx: Tx) => Count = (tx) => async (range) => {
  const turns = await tx.turn.findMany({
    where: { state: { in: ANSWERED_TURNS }, finishedAt: range },
    select: { startedAt: true, finishedAt: true },
    take: MAX_TURNS_READ,
  });
  const slow = turns.filter(
    ({ startedAt, finishedAt }) =>
      (finishedAt?.getTime() ?? 0) - startedAt.getTime() > SLOW_REPLY_MS,
  );
  return { bad: slow.length, total: turns.length };
};

async function stuckMetrics(tx: Tx, now: Date): Promise<Metrics['stuck']> {
  const rows = await tx.conversation.findMany({
    where: {
      control: ConversationControl.ai,
      pendingSince: { lt: new Date(now.getTime() - STUCK_MS) },
      // A draft waiting for the professional's OK is theirs to answer, and an assistant that is
      // off answers nobody on purpose.
      turns: { none: { state: TurnState.draft } },
      tenant: { autonomy: { not: Autonomy.off } },
    },
    select: { pendingSince: true },
  });
  const oldest = Math.min(...rows.map((row) => row.pendingSince?.getTime() ?? now.getTime()));
  const oldestHours = rows.length === 0 ? 0 : Math.floor((now.getTime() - oldest) / MS_PER_HOUR);
  return { count: rows.length, oldestHours };
}

export async function collectMetrics(tx: Tx, now: Date): Promise<Metrics> {
  return {
    ...(await toolMetrics(tx, now)),
    handoffs: await compare(now, handoffCount(tx)),
    sendFailures: await compare(now, sendCount(tx)),
    slowReplies: await compare(now, slowCount(tx)),
    stuck: await stuckMetrics(tx, now),
  };
}
