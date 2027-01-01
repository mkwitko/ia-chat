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
import { forEachTenant, inSendingHours, isolated } from '../waitlist/tenants.ts';
import { nothingAsked } from './nothing-asked.ts';
import type { TurnRequest } from './schedule.ts';
import { startedByProfessional } from './started-by-professional.ts';
import { unansweredMessages } from './turn-media.ts';
import { waitedTooLong } from './waiting-time.ts';

// H-304: what the patient wrote while the professional had the conversation was never answered
// unless they wrote again. Once the pause (H-211) is over, the assistant answers it. H-307: only a
// question or a request, and never at night. H-308: only while it is fresh.

/** Urgency, a robot and a personal contact never come back by themselves. */
const RESUMABLE = [ControlReason.ownerEcho, ControlReason.dashboard, ControlReason.agentHandoff];
/** Only to list candidates; how long one may wait is in waiting-time.ts. */
const LISTED_MS = 86_400_000; // 24 h

export interface ResumeDeps {
  db: Db;
  alert: Alert;
  schedule: (tenantId: string, request: TurnRequest) => Promise<void>;
  /** Is there a question or a request waiting? undefined: not known yet, ask on the next sweep. */
  awaitsAnswer: (scope: {
    tenantId: string;
    conversationId: string;
  }) => Promise<boolean | undefined>;
  now?: Date;
  onlyTenantId?: string;
}

/**
 * The last message of each conversation judged as needing no answer, so it is judged once.
 * ponytail: in memory, a restart judges again; a column if the judge's cost ever shows.
 */
const settled = new Map<string, string>();

/** Returns how many conversations went back to the assistant. */
export async function sweepEndedPauses(deps: ResumeDeps): Promise<number> {
  const now = deps.now ?? new Date();
  let count = 0;
  await forEachTenant(deps, { autonomy: { not: Autonomy.off } }, async (tenantId) => {
    if (!(await inSendingHours({ db: deps.db, now }, tenantId))) return;
    const ids = await deps.db.withTenant(tenantId, (tx) => endedPauses(tx, now));
    for (const id of ids) {
      const request = await isolated(deps, tenantId, resumed(deps, { tenantId, id, now }));
      if (!request) continue;
      await deps.schedule(tenantId, request);
      count += 1;
    }
  });
  return count;
}

async function resumed(deps: ResumeDeps, candidate: Candidate): Promise<TurnRequest | null> {
  const { tenantId, id } = candidate;
  const last = await deps.db.withTenant(tenantId, (tx) => lastToAnswer(tx, candidate));
  if (!last || settled.get(id) === last.id) return null;
  // Outside any transaction: the judge is a network call.
  const awaits = await deps.awaitsAnswer({ tenantId, conversationId: id });
  if (awaits === false) settled.set(id, last.id);
  if (!awaits) return null;
  return deps.db.withTenant(tenantId, (tx) => resume(tx, candidate, last.id));
}

const paused = (now: Date) => ({
  control: ConversationControl.human,
  controlReason: { in: RESUMABLE },
  pauseExpiresAt: { lte: now },
  contact: { personal: false },
});

async function endedPauses(tx: Tx, now: Date): Promise<string[]> {
  const lastMessageAt = { gte: new Date(now.getTime() - LISTED_MS) };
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

/** The patient's last message, when the conversation may go back to the assistant. */
async function lastToAnswer(tx: Tx, { tenantId, id, now }: Candidate) {
  const conversation = await tx.conversation.findFirst({ where: { id, ...paused(now) } });
  if (!conversation) return null;
  const waiting = await waitingMessages(tx, id);
  const [first, last] = [waiting[0], waiting.at(-1)];
  if (!first || !last) return null;
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  if (waitedTooLong(last.createdAt, now, tenant)) return null;
  if (nothingAsked(waiting.map(({ text }) => text))) return null;
  if (await startedByProfessional(tx, conversation, now)) return null;
  return (await isPatient(tx, conversation)) ? { id: last.id, since: first.createdAt } : null;
}

async function resume(tx: Tx, candidate: Candidate, judgedId: string): Promise<TurnRequest | null> {
  const { tenantId, id } = candidate;
  await lockConversation(tx, id);
  // Somebody may have written while the judge was reading.
  const last = await lastToAnswer(tx, candidate);
  if (last?.id !== judgedId) return null;
  await setControl(tx, {
    tenantId,
    conversationId: id,
    to: ConversationControl.ai,
    reason: ControlReason.pauseExpired,
    actor: { type: ActorType.system },
  });
  const { turnVersion } = await tx.conversation.update({
    where: { id },
    data: { pendingSince: last.since },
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
