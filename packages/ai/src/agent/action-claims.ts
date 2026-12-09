import { timesIn } from './clock-times.ts';
import { backed, found, Support, type FoundClaim } from './claims.ts';
import { ActionKind, type ToolFacts } from './facts.ts';
import { PAYMENT_CLAIMS } from './reply-patterns.ts';
import { Violation } from './violations.ts';

// Spec 04, "Validação da saída": actions and payments said as done, one claim per mention.

const LOOKBEHIND = 24;
// "não agendei", "ainda não recebemos o Pix": a denied claim is not a claim.
// H-123: "se está confirmado" doubts; it claims nothing.
const DENIED_BEFORE = /(?:^|[^\p{L}])(?:não|se)\s+$/iu;
// FID-03 live run: "o Pix ainda não foi confirmado" denies inside the match; it was blocked as a
// payment claim and the honest answer became a handoff.
const DENIED_INSIDE = /(?:^|[^\p{L}])não(?!\p{L})/iu;
const SENTENCE_BREAK = /[.!?\n]/;
const FIRST_PERSON_CLAIM = /\b(?:agendei|marquei|cancelei|desmarquei|remarquei)\b/gi;
const RESCHEDULE_STEM = 'remar';
const CANCEL_STEMS = ['cancel', 'desmar'];
const STATE_CLAIM =
  /\b(?:está|esta|ficou|foi|estão|ficaram|foram) (?:agendad|marcad|cancelad|desmarcad|remarcad|confirmad)/gi;

export const before = (text: string, index: number) =>
  text.slice(Math.max(0, index - LOOKBEHIND), index);

const claimMatches = (text: string, patterns: readonly RegExp[]) =>
  patterns
    .flatMap((pattern) => [...text.matchAll(pattern)])
    .filter(
      (match) => !DENIED_BEFORE.test(before(text, match.index)) && !DENIED_INSIDE.test(match[0]),
    );

/** H-52: "recebemos o Pix" needs a paid deposit; a waiting one contradicts it. */
export function paymentClaims(text: string, facts: ToolFacts): FoundClaim[] {
  const support = paymentSupport(facts);
  return claimMatches(text, PAYMENT_CLAIMS).map(() =>
    found(Violation.unconfirmedPayment, ActionKind.paid, support),
  );
}

function paymentSupport(facts: ToolFacts): Support {
  if (facts.actions.includes(ActionKind.paid)) return Support.supported;
  return facts.depositWaiting === true ? Support.contradicted : Support.unsupported;
}

export interface ActionSources {
  facts: ToolFacts;
  bookedTimes?: readonly string[] | undefined;
}

export function actionClaims(text: string, rules: ActionSources): FoundClaim[] {
  const states = claimMatches(text, [STATE_CLAIM]);
  return [...claimMatches(text, [FIRST_PERSON_CLAIM]), ...states].map((match) => {
    const action = actionOf(match[0].toLowerCase());
    const ok =
      rules.facts.actions.includes(action) ||
      (states.includes(match) && restates(text, { action, at: match.index }, rules));
    return backed(Violation.unconfirmedAction, action, ok);
  });
}

/**
 * "Sua avaliação está marcada para quarta às 11h" in a later turn restates a live appointment
 * (lab batch 2): a booked state claim whose sentence names the time of one of them. First-person
 * claims ("agendei") and other actions still need the tool.
 */
function restates(
  text: string,
  claim: { action: ActionKind; at: number },
  rules: ActionSources,
): boolean {
  if (claim.action !== ActionKind.booked) return false;
  const booked = new Set(rules.bookedTimes);
  return timesIn(sentenceAt(text, claim.at)).some((time) => booked.has(time));
}

function sentenceAt(text: string, index: number): string {
  const head = text.slice(0, index).split(SENTENCE_BREAK).at(-1) ?? '';
  const tail = text.slice(index).split(SENTENCE_BREAK)[0] ?? '';
  return head + tail;
}

function actionOf(claim: string): ActionKind {
  // Stems, not "remarc"/"desmarc": "remarquei" and "desmarquei" are spelled with "q".
  if (claim.includes(RESCHEDULE_STEM)) return ActionKind.rescheduled;
  if (CANCEL_STEMS.some((stem) => claim.includes(stem))) return ActionKind.cancelled;
  return ActionKind.booked;
}
