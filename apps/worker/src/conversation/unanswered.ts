import { Autonomy, ConversationControl, HandoffReason, TurnState, type Db, type Tx } from '@app/db';
import type { Alert } from '@app/observability';
import { forEachTenant } from '../waitlist/tenants.ts';
import { HANDOFF_NOTICE } from './handoff.ts';
import type { TurnRequest } from './schedule.ts';
import { RUNNING_MS, runTurn } from './turn.ts';
import { DeliveryMode, type TurnDeps, type TurnReply } from './turn-types.ts';

// H-245: no patient is left without an answer. A turn can be lost (the worker stopped between the
// stored message and the queue), aborted at 45 s or fail for good (provider outage). Every minute
// the conversations still waiting get a new turn; after a few failures the professional takes over.

/** Past the grouping wait, the turn itself and pg-boss's own quick retries. */
const WAITING_MS = 100_000;
/** Older than this the moment has passed: an answer out of nowhere is worse. */
const TOO_OLD_MS = 21_600_000; // 6 h
const MAX_FAILURES = 3;
const NO_MODEL = 'none';

const HAND_OFF: TurnReply = {
  text: HANDOFF_NOTICE,
  model: NO_MODEL,
  costMicroUsd: 0n,
  mode: DeliveryMode.send,
  handoff: true,
  handoffReason: HandoffReason.failed,
};

export interface UnansweredDeps {
  db: Db;
  alert: Alert;
  turn: TurnDeps;
  schedule: (tenantId: string, request: TurnRequest) => Promise<void>;
  now?: Date;
  onlyTenantId?: string;
}

/** Returns how many conversations got a new turn and how many went to the professional. */
export async function sweepUnanswered(deps: UnansweredDeps) {
  const result = { retried: 0, handedOff: 0 };
  const now = deps.now ?? new Date();
  await forEachTenant(deps, { autonomy: { not: Autonomy.off } }, async (tenantId) => {
    const waiting = await deps.db.withTenant(tenantId, (tx) => waitingConversations(tx, now));
    for (const { conversationId, version, failures } of waiting) {
      if (failures < MAX_FAILURES) {
        await deps.schedule(tenantId, { conversationId, version, delayMs: 0 });
        result.retried += 1;
      } else {
        const turn = { ...deps.turn, respond: () => Promise.resolve(HAND_OFF) };
        await runTurn(deps.db, { tenantId, conversationId, version }, turn);
        result.handedOff += 1;
      }
    }
  });
  return result;
}

async function waitingConversations(tx: Tx, now: Date) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const rows = await tx.conversation.findMany({
    where: {
      control: ConversationControl.ai,
      pendingSince: { lt: ago(WAITING_MS), gt: ago(TOO_OLD_MS) },
      // A draft is the professional's to approve; a running turn is still answering.
      turns: {
        none: {
          OR: [
            { state: TurnState.draft },
            { state: TurnState.running, startedAt: { gt: ago(RUNNING_MS) } },
          ],
        },
      },
    },
    select: { id: true, turnVersion: true, pendingSince: true },
  });
  return Promise.all(
    rows.map(async ({ id, turnVersion, pendingSince }) => ({
      conversationId: id,
      version: turnVersion,
      failures: await tx.turn.count({
        where: {
          conversationId: id,
          state: TurnState.failed,
          startedAt: { gte: pendingSince ?? now },
        },
      }),
    })),
  );
}
