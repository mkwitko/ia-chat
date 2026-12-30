import {
  ConversationControl,
  lockConversation,
  notePersonalSuggestion,
  turnMayDeliver,
  TurnState,
  type Db,
  type Tx,
} from '@app/db';
import { AlertEvent } from '@app/observability';
import { handOff } from './handoff.ts';
import { NotifyReason } from '../notify/reasons.ts';
import { sendFinalPart } from './turn-send.ts';
import { notifyProfessional } from './turn-notice.ts';

import { realClock } from './clock.ts';
import { pacedDelayMs } from './pacing.ts';
import { allDeleted, mediaPending, turnMessage, unansweredMessages } from './turn-media.ts';
import { recordConsentWords } from '../agent/client-consent.ts';
import { Restriction, restrictedReply, restrictionOf, waitingAlreadySent } from './restricted.ts';
import { generateInTime } from './timing.ts';
import { botLoopDetected, stopBotLoop } from './bot-loop.ts';
import {
  BUSY_MESSAGE,
  DeliveryMode,
  TurnOutcome,
  type TurnDeps,
  type TurnJob,
  type TurnReply,
  type Claimed,
} from './turn-types.ts';

export * from './turn-types.ts';

const NO_MODEL = 'none';
/** Longer than any turn (45 s and the paced send); an older "running" died with its worker. */
export const RUNNING_MS = 90_000;

/**
 * One turn (spec 03, "Execução do turno"): claim the pending messages, generate outside
 * any transaction, then deliver under the lock only if nothing changed meanwhile.
 */
export async function runTurn(db: Db, job: TurnJob, deps: TurnDeps): Promise<TurnOutcome> {
  const claimed = await db.withTenant(job.tenantId, (tx) => claim(tx, job));
  if (!claimed) return TurnOutcome.stale;
  const clock = deps.clock ?? realClock;
  const started = clock.now();
  try {
    // Consent words count even when no model runs (restricted tenant): "PARAR" is always honoured.
    const restricted = claimed.restriction !== Restriction.none;
    if (restricted)
      await recordConsentWords(db, {
        tenantId: job.tenantId,
        contactId: claimed.contactId,
        messages: claimed.messages,
      });
    const generated = restricted
      ? { aborted: false as const, reply: restrictedAnswer(claimed) }
      : await generateInTime(deps, { ...job, ...claimed });
    if (generated.aborted) return await abortTurn(db, { job, turnId: claimed.turnId, deps });
    const { reply } = generated;
    // E-15: a plausible delay, counting the time already spent generating.
    if (reply?.mode === DeliveryMode.send)
      await clock.sleep(pacedDelayMs(reply.text, clock.now() - started));
    const outcome = await db.withTenant(job.tenantId, (tx) =>
      deliver(tx, { job, turnId: claimed.turnId, reply, deps }),
    );
    await notifyProfessional({ job, turnId: claimed.turnId, outcome, reply, deps });
    return outcome;
  } catch (error) {
    await db.withTenant(job.tenantId, (tx) =>
      finish(tx, claimed.turnId, { state: TurnState.failed }),
    );
    throw error;
  }
}

/** H-217: nothing before the first payment; the waiting message at most once per 24 h. */
const restrictedAnswer = ({ restriction, waitingSent }: Claimed): TurnReply | null =>
  restriction === Restriction.silent || waitingSent ? null : restrictedReply();

/**
 * Past 45 s: tell the patient to hold on, notify the professional, keep the turn as failed. The
 * messages stay pending and the sweep of unanswered.ts tries again (H-245).
 */
async function abortTurn(
  db: Db,
  { job, turnId, deps }: { job: TurnJob; turnId: string; deps: TurnDeps },
): Promise<TurnOutcome> {
  const busy: TurnReply = {
    text: BUSY_MESSAGE,
    model: NO_MODEL,
    costMicroUsd: 0n,
    mode: DeliveryMode.send,
    handoff: false,
    keepsPending: true,
  };
  await db.withTenant(job.tenantId, async (tx) => {
    await deliver(tx, { job, turnId, reply: busy, deps });
    await finish(tx, turnId, { state: TurnState.failed });
    // The abandoned generation keeps running: a new version makes its effect tools fail the
    // turn check (turnStillCurrent) instead of committing after the patient was told to wait.
    await tx.conversation.update({
      where: { id: job.conversationId },
      data: { turnVersion: { increment: 1 } },
    });
  });
  deps.alert?.(AlertEvent.turnAborted, {
    tenantId: job.tenantId,
    conversationId: job.conversationId,
    turnId,
  });
  deps.notify?.({
    tenantId: job.tenantId,
    conversationId: job.conversationId,
    reason: NotifyReason.turnTimeout,
  });
  return TurnOutcome.aborted;
}

/** H-245: a retry and the sweep may ask for the same version; under the lock only one runs. */
async function alreadyRunning(tx: Tx, { conversationId, version }: TurnJob): Promise<boolean> {
  const since = new Date(Date.now() - RUNNING_MS);
  const where = { conversationId, version, state: TurnState.running, startedAt: { gt: since } };
  return (await tx.turn.count({ where })) > 0;
}

async function claim(tx: Tx, job: TurnJob): Promise<Claimed | null> {
  await lockConversation(tx, job.conversationId);
  const conversation = await tx.conversation.findUnique({ where: { id: job.conversationId } });
  if (
    conversation?.control !== ConversationControl.ai ||
    conversation.turnVersion !== job.version ||
    !conversation.pendingSince
  )
    return null;
  if (await alreadyRunning(tx, job)) return null;
  const messages = await unansweredMessages(tx, job.conversationId, conversation.pendingSince);
  if (await allDeleted(tx, conversation, messages)) return null;
  // E-10: the media job asks for a new turn when the transcript (or the failure) is in.
  if (mediaPending(messages, new Date())) return null;
  if (await botLoopDetected(tx, job.conversationId)) {
    await stopBotLoop(tx, { tenantId: job.tenantId, conversationId: job.conversationId });
    return null;
  }
  const turn = await tx.turn.create({
    data: {
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      version: job.version,
      messageIds: messages.map((message) => message.id),
      state: TurnState.running,
    },
  });
  return {
    turnId: turn.id,
    messages: messages.map(turnMessage),
    lastProviderMessageId: messages.at(-1)?.providerMessageId ?? null,
    restriction: await restrictionOf(tx, job.tenantId),
    waitingSent: await waitingAlreadySent(tx, job.conversationId),
    contactId: conversation.contactId,
  };
}

interface Delivery {
  job: TurnJob;
  turnId: string;
  reply: TurnReply | null;
  deps: TurnDeps;
}

/** Send lock (spec 03, "Trava de envio"): control 'ai' and the same turn_version, row locked. */
async function deliver(tx: Tx, { job, turnId, reply, deps }: Delivery): Promise<TurnOutcome> {
  const locked = await lockConversation(tx, job.conversationId);
  if (!turnMayDeliver(locked, job.version)) {
    await finish(tx, turnId, { state: TurnState.discarded, reply });
    return TurnOutcome.discarded;
  }
  if (!reply) {
    await tx.conversation.update({
      where: { id: job.conversationId },
      data: { pendingSince: null },
    });
    await finish(tx, turnId, { state: TurnState.discarded });
    return TurnOutcome.skipped;
  }
  if (reply.mode === DeliveryMode.draft) {
    await finish(tx, turnId, { state: TurnState.draft, reply, draftText: reply.text });
    return TurnOutcome.draft;
  }
  await sendFinalPart(tx, { job, reply, deps });
  if (reply.handoff)
    await handOff(tx, {
      tenantId: job.tenantId,
      conversationId: job.conversationId,
      urgent: reply.urgent === true,
    });
  if (reply.looksPersonal) await notePersonalSuggestion(tx, job);
  await finish(tx, turnId, { state: TurnState.sent, reply });
  return TurnOutcome.sent;
}

interface Finish {
  state: TurnState;
  reply?: TurnReply | null;
  draftText?: string;
}

async function finish(tx: Tx, turnId: string, { state, reply, draftText }: Finish): Promise<void> {
  await tx.turn.update({
    where: { id: turnId },
    data: {
      state,
      finishedAt: new Date(),
      draftText: draftText ?? null,
      ...(draftText && reply?.proposal ? { proposal: reply.proposal } : {}),
      // Approve mode: the handoff the model asked for waits for the approval (decideDraft).
      ...(draftText && reply?.handoff ? { handoff: true } : {}),
      validationBlocked: reply?.validationBlocked ?? false,
      violations: [...(reply?.violations ?? [])],
      ...(reply
        ? {
            model: reply.model,
            promptVersion: reply.promptVersion ?? null,
            costMicroUsd: reply.costMicroUsd,
          }
        : {}),
    },
  });
}
