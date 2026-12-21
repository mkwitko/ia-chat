import {
  BudgetExceededError,
  modelKey,
  PROMPT_VERSION,
  type AiGateway,
  type Violation,
} from '@app/ai';
import {
  AgentCopy,
  generateChecked,
  type BlockedDraft,
  introducedAfter,
  blockedText,
  urgencyClass,
  prefilter,
  PrefilterKind,
  type UrgencyClass,
} from '@app/agent';
import { Autonomy, ConsentKind, tenantFeatures, type CalendarResolver, type Db } from '@app/db';
import { DeliveryMode, type RespondInput, type TurnReply } from '../conversation/turn.ts';
import { fixedSentRecently } from '../conversation/recent-fixed.ts';
import { awayReply, loadAgentInput, type AgentInput } from './context.ts';
import { recordConsentWords } from './client-consent.ts';
import { healthGuard, type EventLog } from './health-guard.ts';
import { refreshSummary } from './summary.ts';
import { judgedUrgency } from './judged-urgency.ts';
import { conversationTools, type ToolEffects } from './tools.ts';
import type { BookingLinkConfig } from './booking-link-tool.ts';
import { replyText } from './reply-text.ts';
import { paymentLinkConfig, type PaymentsSetup } from './payment-link-tool.ts';

// Spec 04, "Fluxo de um turno": pre-filters, context, one model call with tools, limits.

const NO_MODEL = 'none';
/** Violation names only, never the text (CLAUDE.md: logs carry no message content). */
export const VALIDATION_BLOCKED = 'agent.validation_blocked';
const VALIDATION_ADVISORY = 'agent.validation_advisory';
export const CLAIMS_CHECKED = 'agent.claims';
const NO_COST = 0n;
/** H-219: these fixed answers go once per 24 h and never carry the introduction. */
const PLAIN_FIXED: ReadonlySet<string> = new Set([
  AgentCopy.unsupported,
  AgentCopy.mediaUnavailable,
]);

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
    let input = await deps.db.withTenant(turn.tenantId, (tx) =>
      loadAgentInput(tx, turn.conversationId, now),
    );
    const urgent = urgentReply(
      await canWarn(deps, turn.tenantId),
      urgencyClass(turn.messages),
      input,
    );
    const prefiltered = await applyPrefilter(deps.db, turn, { input, urgent });
    // Off (E-18b, spec 04): no LLM at all, the judge included; only the word list and fixed copy run.
    const off = input.autonomy === Autonomy.off;
    // null (nothing to answer) is a decision too; only undefined goes on to the judge.
    const filtered =
      prefiltered === undefined && !off
        ? await judgedUrgency(deps.gateway, turn, urgent)
        : prefiltered;
    if (filtered !== undefined)
      return (
        filtered && (PLAIN_FIXED.has(filtered.text) ? filtered : introducedReply(filtered, input))
      );
    if (off) return awayReply(input, (away) => introducedReply(fixed(away, false), input));
    await refreshSummary({ db: deps.db, gateway: deps.gateway, log: deps.log ?? NO_LOG }, turn);
    input = await deps.db.withTenant(turn.tenantId, (tx) =>
      loadAgentInput(tx, turn.conversationId, now),
    );
    return generate(deps, { turn, input });
  };
}

/** undefined: go on to the model. null or a reply: the pre-filter decided. */
async function applyPrefilter(
  db: Db,
  turn: RespondInput,
  { input, urgent }: { input: AgentInput; urgent: TurnReply },
): Promise<TurnReply | null | undefined> {
  // Consent first: "PARAR" counts even when urgency picks the reply.
  const recorded = await recordConsentWords(db, {
    tenantId: turn.tenantId,
    contactId: input.contactId,
    messages: turn.messages,
  });
  const { kind } = prefilter(turn.messages, input.urgencyTerms);
  if (kind === PrefilterKind.urgency) return urgent;
  if (kind === PrefilterKind.ignore) return null;
  if (kind === PrefilterKind.unsupported) return oncePerDay(db, turn, AgentCopy.unsupported);
  if (kind === PrefilterKind.mediaUnavailable)
    return oncePerDay(db, turn, AgentCopy.mediaUnavailable);
  // Image or document alone: nothing is read (RN-22); the professional is told and takes over.
  if (kind === PrefilterKind.media) return fixed(AgentCopy.mediaReceived, true);
  if (recorded === ConsentKind.opt_out) return fixed(AgentCopy.optOutConfirmation, false);
  // Only the client brings consent back, and only after an opt-out; otherwise it is just a word.
  if (recorded === ConsentKind.opt_in) return fixed(AgentCopy.optInConfirmation, false);
  return undefined;
}

/** H-219: the second time inside 24 h nothing is sent (null: nothing to answer). */
async function oncePerDay(db: Db, turn: RespondInput, text: string): Promise<TurnReply | null> {
  const repeated = await db.withTenant(turn.tenantId, (tx) =>
    fixedSentRecently(tx, { conversationId: turn.conversationId, text }),
  );
  return repeated ? null : fixed(text, false);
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
      const blocked = blockedReply(input, { turn, violations: checked.violations });
      return introducedReply(blocked, input);
    }
    // H-123: advisory checks, names only (no message content).
    if (checked.advisory.length)
      (deps.log ?? NO_LOG)({ violations: checked.advisory }, VALIDATION_ADVISORY);
    const mode = input.autonomy === Autonomy.approve ? DeliveryMode.draft : DeliveryMode.send;
    return {
      text: replyText(checked.result.text, { input, turn, effects }),
      model: modelKey(checked.result.model),
      promptVersion: PROMPT_VERSION,
      costMicroUsd: checked.result.costMicroUsd,
      mode,
      handoff: effects.handoff,
      proposal: mode === DeliveryMode.draft ? effects.proposal : undefined,
    };
  } catch (error) {
    // Spec 04: a turn or conversation over its cost cap goes to the professional.
    if (error instanceof BudgetExceededError)
      return introducedReply(fixed(AgentCopy.handoffNotice(input.profile), true), input);
    throw error;
  }
}

function logClaims(log: EventLog | undefined, claims: Record<string, number>): void {
  if (Object.keys(claims).length) (log ?? NO_LOG)({ claims }, CLAIMS_CHECKED);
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

/** Fixed answers keep their message first (SAMU before anything) and introduce after. */
function introducedReply(reply: TurnReply, input: AgentInput): TurnReply {
  return { ...reply, text: introducedAfter(reply.text, input) };
}

function urgentReply(notified: boolean, urgency: UrgencyClass, { profile }: AgentInput): TurnReply {
  const text = AgentCopy.emergency(notified, urgency, profile.identity);
  return { ...fixed(text, true), urgent: true };
}

/** The emergency answer may only say "já avisei" when a push can really reach someone. */
async function canWarn(deps: AgentDeps, tenantId: string): Promise<boolean> {
  if (!deps.pushEnabled) return false;
  const devices = await deps.db.withTenant(tenantId, (tx) => tx.pushSubscription.count());
  return devices > 0;
}

/** H-59: failed the checks twice; the professional answers, and the quality report counts it. */
/** H-123: a check that is not about safety gets its fixed answer (`blockedText`), no handoff. */
function blockedReply(
  input: AgentInput,
  { turn, violations }: { turn: RespondInput; violations: Violation[] },
): TurnReply {
  const said = turn.messages.map((message) => message.text ?? '').join('\n');
  const text = blockedText(violations, said);
  if (!text)
    return { ...fixed(AgentCopy.handoffNotice(input.profile), true), validationBlocked: true };
  return { ...fixed(text, false), validationBlocked: true };
}

/** Deterministic answers skip approval: an emergency message must not wait for a draft. */
function fixed(text: string, handoff: boolean): TurnReply {
  return { text, model: NO_MODEL, costMicroUsd: NO_COST, mode: DeliveryMode.send, handoff };
}
