import { BudgetExceededError, modelKey, PROMPT_VERSION, type AiGateway } from '@app/ai';
import { generateChecked, type BlockedDraft, onlyHypothetical, urgencyClass } from '@app/agent';
import { Autonomy, HandoffReason, tenantFeatures, type CalendarResolver, type Db } from '@app/db';
import { DeliveryMode, type RespondInput, type TurnReply } from '../conversation/turn.ts';
import { PLAIN_FIXED } from '../conversation/recent-fixed.ts';
import { awayReply, loadAgentInput, type AgentInput } from './context.ts';
import { atTheDoor, withArrival } from './arrival.ts';
import { canWarn } from './can-warn.ts';
import { applyPrefilter } from './apply-prefilter.ts';
import { farewellToSkip } from './farewell.ts';
import { withFile } from './file-reply.ts';
import { withLateCancel } from './late-cancel.ts';
import { withPayment } from './payment-said.ts';
import {
  blockedReply,
  fixed,
  handedOver,
  handoffOf,
  introducedReply,
  urgentReply,
} from './fixed-reply.ts';
import { healthGuard, type EventLog } from './health-guard.ts';
import { refreshSummary } from './summary.ts';
import { judgedUrgency } from './judged-urgency.ts';
import { looksPersonal } from './looks-personal.ts';
import { watchMessage, withWatched } from './watch-message.ts';
import { conversationTools, type ToolEffects } from './tools.ts';
import type { BookingLinkConfig } from './booking-link-tool.ts';
import { logAdvisory, logClaims } from './reply-log.ts';
import { replyText } from './reply-text.ts';
import { paymentLinkConfig, type PaymentsSetup } from './payment-link-tool.ts';

// Spec 04, "Fluxo de um turno": pre-filters, context, one model call with tools, limits.

/** Violation names only, never the text (CLAUDE.md: logs carry no message content). */
export const VALIDATION_BLOCKED = 'agent.validation_blocked';

export interface AgentDeps {
  db: Db;
  gateway: AiGateway;
  now?: () => Date;
  /** Web Push keys are configured; without them no professional can be warned. */
  pushEnabled?: boolean;
  /** Google Calendar (E-21); without it the agenda runs on our own rules. */
  calendar?: CalendarResolver;
  /** Structured events without message content. */
  log?: EventLog | undefined;
  /** H-83: the web origin and key of the booking link; absent, the tool is not offered. */
  bookingLink?: BookingLinkConfig | undefined;
  /** H-210 (E): Asaas and the key of the sub-accounts; absent, enviar_link_pagamento is not offered. */
  payments?: PaymentsSetup | undefined;
  /** Lab only (H-197): sees the text of a draft the checks blocked. Production wiring never sets it. */
  onBlockedDraft?: ((draft: BlockedDraft) => void) | undefined;
}

const NO_LOG: EventLog = () => undefined;

export function createConversationAgent(
  deps: AgentDeps,
): (input: RespondInput) => Promise<TurnReply | null> {
  return async (turn) => {
    const now = deps.now?.() ?? new Date();
    const input = await deps.db.withTenant(turn.tenantId, (tx) =>
      loadAgentInput(tx, turn.conversationId, now),
    );
    // Side by side: what Jev notices (H-270, H-299) never delays the answer.
    const [reply, personal, watched] = await Promise.all([
      answer(deps, turn, { input, now }),
      looksPersonal(deps, turn, input),
      watchMessage({ ...deps, now }, turn, input),
    ]);
    if (!reply) return reply;
    const told = withFile(withArrival(withWatched(reply, watched, input), turn), turn);
    const noted = await withLateCancel({ db: deps.db, now }, withPayment(told, turn), {
      turn,
      input,
    });
    return personal ? { ...noted, looksPersonal: true } : noted;
  };
}

async function answer(
  deps: AgentDeps,
  turn: RespondInput,
  { input, now }: { input: AgentInput; now: Date },
): Promise<TurnReply | null> {
  const notified = await canWarn(deps, turn.tenantId);
  const urgent = urgentReply(notified, urgencyClass(turn.messages), input);
  // Off (E-18b, spec 04): no LLM at all, the judge included; only the word list and fixed copy run.
  const off = input.autonomy === Autonomy.off;
  const texts = turn.messages.map(({ text }) => text ?? '');
  const listed = !off && onlyHypothetical(texts, input.urgencyTerms);
  const prefiltered = await applyPrefilter(deps, turn, { input, urgent, now, asked: listed });
  // null (nothing to answer) is a decision too; only undefined goes on to the judge.
  const filtered =
    prefiltered === undefined && !off
      ? await judgedUrgency(deps.gateway, turn, { urgent, listed })
      : prefiltered;
  if (filtered !== undefined)
    return (
      filtered && (PLAIN_FIXED.has(filtered.text) ? filtered : introducedReply(filtered, input))
    );
  if (off) return awayReply(input, (away) => introducedReply(fixed(away, false), input));
  const waiting = await atTheDoor({ db: deps.db, now }, turn, { input, notified });
  if (waiting) return introducedReply(waiting, input);
  if (await farewellToSkip({ db: deps.db, now }, turn)) return null;
  await refreshSummary({ db: deps.db, gateway: deps.gateway, log: deps.log ?? NO_LOG }, turn);
  const summarized = await deps.db.withTenant(turn.tenantId, (tx) =>
    loadAgentInput(tx, turn.conversationId, now),
  );
  return generate(deps, { turn, input: summarized });
}

async function generate(
  deps: AgentDeps,
  { turn, input }: { turn: RespondInput; input: AgentInput },
): Promise<TurnReply> {
  const effects: ToolEffects = { handoff: false };
  try {
    const tools = await turnTools(deps, { turn, input, effects });
    const checked = await generateChecked({
      gateway: deps.gateway,
      turn,
      input,
      tools,
      onBlockedDraft: deps.onBlockedDraft,
      onAttempt: () => delete effects.proposal, // H-84: a retry starts clean
    });
    // FID-04 (H-144): claim counts per category and support, when there are any; never the text.
    logClaims(deps.log, checked.claims);
    // Spec 04: failed the checks twice; the professional answers instead.
    if (!checked.ok) {
      (deps.log ?? NO_LOG)({ violations: checked.violations }, VALIDATION_BLOCKED);
      const blocked = blockedReply(input, { turn, violations: checked.violations, effects });
      return introducedReply(blocked, input);
    }
    // H-123: advisory checks, names only (no message content).
    logAdvisory(deps.log, checked.advisory);
    const mode = input.autonomy === Autonomy.approve ? DeliveryMode.draft : DeliveryMode.send;
    return {
      text: replyText(checked.result.text, { input, turn, effects }),
      model: modelKey(checked.result.model),
      promptVersion: PROMPT_VERSION,
      costMicroUsd: checked.result.costMicroUsd,
      mode,
      ...handoffOf(effects, checked.result.text),
      violations: checked.advisory,
      proposal: mode === DeliveryMode.draft ? effects.proposal : undefined,
      visitNotice: effects.visitNotice,
    };
  } catch (error) {
    // Spec 04: a turn or conversation over its cost cap goes to the professional.
    if (error instanceof BudgetExceededError)
      return introducedReply(handedOver(input, effects, HandoffReason.cost_limit), input);
    throw error;
  }
}

async function turnTools(
  deps: AgentDeps,
  { turn, input, effects }: { turn: RespondInput; input: AgentInput; effects: ToolEffects },
) {
  return conversationTools(
    {
      db: deps.db,
      tenantId: turn.tenantId,
      contactId: input.contactId,
      conversationId: turn.conversationId,
      turnId: turn.turnId,
      turnVersion: turn.version,
      now: deps.now?.() ?? new Date(),
      timezone: input.timezone,
      effects,
      health: healthGuard({ gateway: deps.gateway, log: deps.log ?? NO_LOG, scope: turn }),
      calendar: deps.calendar,
      bookingLink: deps.bookingLink,
      paymentLink: await paymentLinkConfig(deps.db, {
        tenantId: turn.tenantId,
        setup: deps.payments,
      }),
      features: await tenantFeatures(deps.db, turn.tenantId),
      preregistration: input.preregistration,
      // H-84: a draft waits for the professional; effect tools only propose, the approval acts.
      proposeOnly: input.autonomy === Autonomy.approve,
    },
    { plan: input.plan, nextDayOnly: input.state.nextDayOnly === true },
  );
}
