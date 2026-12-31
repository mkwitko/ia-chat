import {
  ActorType,
  Autonomy,
  ControlReason,
  ConversationControl,
  lockConversation,
  MessageAuthor,
  personalSuggested,
  setControl,
  type Db,
  type Tx,
} from '@app/db';
import type { Alert } from '@app/observability';
import { forEachTenant, isolated } from '../waitlist/tenants.ts';
import { nothingAsked } from './nothing-asked.ts';
import type { TurnRequest } from './schedule.ts';
import { unansweredMessages } from './turn-media.ts';

// H-304: what the patient wrote while the professional had the conversation was never answered
// unless they wrote again. Once the pause (H-211) is over, the assistant answers it.

/** Urgency, a robot and a personal contact never come back by themselves. */
const RESUMABLE = [ControlReason.ownerEcho, ControlReason.dashboard, ControlReason.agentHandoff];
/** Same limit as unanswered.ts: later than this, an answer out of nowhere is worse. */
const TOO_OLD_MS = 21_600_000; // 6 h

export interface ResumeDeps {
  db: Db;
  alert: Alert;
  schedule: (tenantId: string, request: TurnRequest) => Promise<void>;
  now?: Date;
  onlyTenantId?: string;
}

/** Returns how many conversations went back to the assistant. */
export async function sweepEndedPauses(deps: ResumeDeps): Promise<number> {
  const now = deps.now ?? new Date();
  let resumed = 0;
  await forEachTenant(deps, { autonomy: { not: Autonomy.off } }, async (tenantId) => {
    const ids = await deps.db.withTenant(tenantId, (tx) => endedPauses(tx, now));
    for (const id of ids) {
      const work = deps.db.withTenant(tenantId, (tx) => resume(tx, { tenantId, id, now }));
      const request = await isolated(deps, tenantId, work);
      if (!request) continue;
      await deps.schedule(tenantId, request);
      resumed += 1;
    }
  });
  return resumed;
}

const paused = (now: Date) => ({
  control: ConversationControl.human,
  controlReason: { in: RESUMABLE },
  pauseExpiresAt: { lte: now },
  contact: { personal: false },
});

async function endedPauses(tx: Tx, now: Date): Promise<string[]> {
  const lastMessageAt = { gte: new Date(now.getTime() - TOO_OLD_MS) };
  const rows = await tx.conversation.findMany({
    where: { ...paused(now), lastMessageAt },
    select: { id: true },
  });
  return rows.map(({ id }) => id);
}

interface Candidate {
  tenantId: string;
  id: string;
  now: Date;
}

async function resume(tx: Tx, { tenantId, id, now }: Candidate): Promise<TurnRequest | null> {
  await lockConversation(tx, id);
  // The professional may have written since the list was read.
  const conversation = await tx.conversation.findFirst({ where: { id, ...paused(now) } });
  if (!conversation) return null;
  const waiting = await waitingMessages(tx, id);
  const [first, last] = [waiting[0], waiting.at(-1)];
  if (!first || !last || now.getTime() - last.createdAt.getTime() > TOO_OLD_MS) return null;
  if (nothingAsked(waiting.map(({ text }) => text))) return null;
  if (!(await isPatient(tx, conversation))) return null;
  await setControl(tx, {
    tenantId,
    conversationId: id,
    to: ConversationControl.ai,
    reason: ControlReason.pauseExpired,
    actor: { type: ActorType.system },
  });
  const { turnVersion } = await tx.conversation.update({
    where: { id },
    data: { pendingSince: first.createdAt },
  });
  return { conversationId: id, version: turnVersion, delayMs: 0 };
}

/** What the patient wrote after the last answer, the assistant's or the professional's. */
async function waitingMessages(tx: Tx, conversationId: string) {
  const answer = await tx.message.findFirst({
    where: { conversationId, author: { in: [MessageAuthor.ai, MessageAuthor.human] } },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });
  return unansweredMessages(tx, conversationId, answer?.createdAt ?? new Date(0));
}

/**
 * The professional also talks to friends and suppliers on this number. The assistant only comes
 * back by itself where it already answered or where there is a visit.
 */
async function isPatient(
  tx: Tx,
  { id, contactId }: { id: string; contactId: string },
): Promise<boolean> {
  if (await personalSuggested(tx, id)) return false;
  const where = { conversationId: id, author: MessageAuthor.ai };
  if ((await tx.message.count({ where })) > 0) return true;
  return (await tx.appointment.count({ where: { contactId } })) > 0;
}
