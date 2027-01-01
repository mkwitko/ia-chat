import { Violation } from '@app/ai';
import {
  AgentCopy,
  blockedText,
  introducedAfter,
  type ToolEffects,
  type UrgencyClass,
} from '@app/agent';
import { HandoffReason } from '@app/db';
import { DeliveryMode, type RespondInput, type TurnReply } from '../conversation/turn.ts';
import type { AgentInput } from './context.ts';

// Replies written in code: no model, no cost, no approval.

const NO_MODEL = 'none';
const NO_COST = 0n;
/** The person asked something only the professional answers; the confirmation alone is not enough. */
const PROFESSIONAL_ONLY = new Set<Violation>([
  Violation.clinicalConduct,
  Violation.unconfirmedPayment,
]);

/** H-59: failed the checks twice; the professional answers, and the quality report counts it. */
/** H-123: a check that is not about safety gets its fixed answer (`blockedText`), no handoff. */
export function blockedReply(
  input: AgentInput,
  {
    turn,
    violations,
    effects,
  }: { turn: RespondInput; violations: Violation[]; effects: ToolEffects },
): TurnReply {
  const said = turn.messages.map((message) => message.text ?? '').join('\n');
  const blocked = { validationBlocked: true, violations };
  const text = blockedText(violations, said);
  // H-248: the agenda already changed; the row is told, and nobody has to take over for that.
  const forProfessional = violations.some((one) => PROFESSIONAL_ONLY.has(one));
  if (effects.done && !effects.handoff && !forProfessional)
    return { ...fixed(withDone(effects, text), false), ...blocked };
  if (!text) return { ...handedOver(input, effects, HandoffReason.blocked), ...blocked };
  return { ...fixed(text, false), ...blocked };
}

const withDone = ({ done }: ToolEffects, text: string | null): string =>
  [done, text].filter(Boolean).join('\n\n');

/** Deterministic answers skip approval: an emergency message must not wait for a draft. */
export function fixed(text: string, handoff: boolean): TurnReply {
  return { text, model: NO_MODEL, costMicroUsd: NO_COST, mode: DeliveryMode.send, handoff };
}

/** H-306: a fixed answer that passes the conversation on, and why. */
export const passedOn = (text: string, handoffReason: HandoffReason): TurnReply => ({
  ...fixed(text, true),
  handoffReason,
});

/** The professional takes over; what this turn already did in the agenda is said first. */
export const handedOver = (
  input: AgentInput,
  effects: ToolEffects,
  reason: HandoffReason,
): TurnReply => passedOn(withDone(effects, AgentCopy.handoffNotice(input.profile)), reason);

/** SAMU or CVV, written by the model: the professional has to know, whatever it called. */
const EMERGENCY_NUMBER = /\b(?:192|188)\b/;

const NO_INTEREST = /(?<!\p{L})não\s+(?:há|tem|temos|tenho)\s+interesse/iu;

/** H-307: a handoff over health that was sent back still happens when the answer is an emergency. */
export function handoffOf(effects: ToolEffects, text: string) {
  const { handoff, handoffReason, healthRechecked } = effects;
  // H-312: the seller got the no the clinic chose; nothing is left for the professional.
  if (handoff && effects.sellerSentBack && NO_INTEREST.test(text))
    return { handoff: false, handoffReason: undefined };
  if (!handoff && healthRechecked && EMERGENCY_NUMBER.test(text))
    return { handoff: true, handoffReason: HandoffReason.urgency };
  return { handoff, handoffReason };
}

/** Fixed answers keep their message first (SAMU before anything) and introduce after. */
export function introducedReply(reply: TurnReply, input: AgentInput): TurnReply {
  return reply.silent ? reply : { ...reply, text: introducedAfter(reply.text, input) };
}

export function urgentReply(
  notified: boolean,
  urgency: UrgencyClass,
  { profile }: AgentInput,
): TurnReply {
  const text = AgentCopy.emergency(notified, urgency, profile.identity);
  return { ...passedOn(text, HandoffReason.urgency), urgent: true };
}
