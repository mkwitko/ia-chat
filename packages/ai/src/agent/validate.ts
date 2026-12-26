import { Sensitivity } from '@app/core';
import { timeMatches, timesIn } from './clock-times.ts';
import { consultedTimes, offersAt } from './consulted-times.ts';
import { datedSlotsIn, unknownSlots } from './dated.ts';
import { discountPercentsIn } from './discount-claims.ts';
import { givesConduct, termPattern } from './reply-patterns.ts';
import type { ToolFacts } from './facts.ts';
import { ADVISORY, Violation } from './violations.ts';
import { replyClaims, usesInternalTerm } from './reply-claims.ts';
import { actionClaims, paymentClaims } from './action-claims.ts';
import { handoffClaims } from './handoff-claims.ts';
import { backed, type FoundClaim, type ResponseClaim } from './claims.ts';
import { blocks, logsOnly, tallyOf, verifyClaims, violationsWhere } from './claim-verify.ts';
import type { Ledger } from './evidence.ts';
import { contactClaims } from './contact-claims.ts';
import { weekdayClaims } from './weekday-slots.ts';
import { wrongDeadline } from './deadline-claims.ts';
import { moneyMatches } from './money.ts';
import { lockedCents, type ConditionalPrice } from './conditional-price.ts';
import { ambiguousPriceReference, talksAboutMoney, type LastExchange } from './price-reference.ts';

export { factsFromToolOutputs, type ToolFacts, type ToolOutput } from './facts.ts';
export { SPOKEN_HOURS, timesIn } from './clock-times.ts';
export type { LastExchange } from './price-reference.ts';

// Spec 04, "Validação da saída": deterministic checks before anything is sent.

export { ADVISORY, Violation };

export interface ReplyRules {
  catalogCents: readonly number[];
  pricesForbidden: boolean;
  /** Clinical conduct is checked only for `health` segments. */
  sensitivity: Sensitivity;
  /** Specialty terms (promises of result, "cura"...). */
  forbiddenTerms: readonly string[];
  /** HH:MM allowed without a tool: opening hours and existing appointments. */
  allowedTimes: readonly string[];
  /** HH:MM the patient wrote: allowed only where the reply says the time is not available. */
  patientTimes?: readonly string[];
  /** HH:MM of the client's live appointments: "está marcada ... às 11h" restates one of them. */
  bookedTimes?: readonly string[];
  /** H-95: amounts the patient wrote; allowed only where the reply refuses them ("não faço por 130"). */
  patientCents?: readonly number[];
  /** H-95: "DD/MM HH:MM" the agenda state and earlier replies hold, besides this turn's tools. */
  knownSlots?: readonly string[];
  /** H-99: the state's local clock ("segunda-feira, 04/01/2027, 09:06"): its time is a fact. */
  now?: string;
  /** H-123: what the patient wrote; the lowercase names of other people come from it. */
  patientText?: string;
  /** H-123: HH:MM offered earlier or held in the agenda state; they back "tenho às 9h". */
  offeredTimes?: readonly string[];
  /** H-118: the professional's name, only when the reply speaks as the professional. */
  ownName?: string;
  /** H-121: the professional, the team and the services: names that are no third party. */
  knownNames?: readonly string[];
  /** H-163: the last turn, to tell "a primeira" from a service named in full. */
  lastExchange?: LastExchange | undefined;
  /** H-190: amounts the owner wrote only with a condition; said only if the patient mentioned it. */
  conditionalPrices?: readonly ConditionalPrice[];
  /** H-256: everything the turn read, as text: profile, state, chat and tool results. */
  written?: string;
  /** H-256: what the owner wrote about each service (preparation, attire): theirs to repeat. */
  ownerCare?: string;
  facts: ToolFacts;
  /** FID-04: the ledger the rules came from; it only links claims to evidence ids. */
  ledger?: Ledger;
}

const MAX_CHARS = 900;
const REAIS = /\d\s?reais\b/i;
/** "reais" said with no amount the money patterns read. */
const REAIS_VALUE = 'reais';
// Clause of a reply: a time the patient asked for may appear only in a clause that denies it.
const CLAUSE_BREAK = /[,.;:!?\n]|(?:^|[^\p{L}])mas(?=[^\p{L}]|$)/iu;
// H-95: "nem às 7h30" denies too (live re-run of horario-inexistente was blocked twice).
const DENIAL = /(?:^|[^\p{L}])(?:não|nem|indisponível|ocupad[oa])(?=[^\p{L}]|$)/iu;
// "Vou confirmar se quarta às 15h está livre": checking the patient's time is not offering it.
const CHECK_VERB = /(?:^|[^\p{L}])(?:confirm|verific|consult|chec|confer)/iu;
const IF_WORD = /[^\p{L}]se(?=[^\p{L}]|$)/iu;
const SYSTEM_MARKUP = /<\/?[a-z_]+>|\{\s*"|\[\s*\{/i;
// H-83: a booking link (the page path with a token); other links (the owner's site) are free.
const BOOKING_LINK = /https?:\/\/[^\s/]+\/agendar#[\w-]+(?:\.[\w-]+)?/g;

// H-210 (E): a payment link (Asaas invoice page); it must be the one enviar_link_pagamento returned.
const PAYMENT_LINK = /https?:\/\/(?:[\w-]+\.)*asaas\.com\/[\w\-./?=&%#]*[\w\-/=]/g;

const ORDER: readonly Violation[] = Object.values(Violation);
const byOrder = (a: Violation, b: Violation) => ORDER.indexOf(a) - ORDER.indexOf(b);

export interface ReplyCheck {
  /** Every violation, blocking and logged, in the order of `Violation`. */
  violations: Violation[];
  /** H-144: form checks plus contradicted claims plus unsupported high-precision claims. */
  blocking: Violation[];
  /** Unsupported claims of a low-precision category: their names are logged. */
  advisory: Violation[];
  claims: ResponseClaim[];
  /** Count per "category.support"; the only thing about claims that is logged. */
  tally: Record<string, number>;
}

/** FID-04: form checks, then the reply's claims verified against the evidence. */
export function checkReply(text: string, rules: ReplyRules): ReplyCheck {
  const claims = text.trim() ? verifyClaims(claimsOf(text, rules), rules.ledger) : [];
  const form = formViolations(text, rules);
  const blocking = [...form, ...violationsWhere(claims, blocks)].sort(byOrder);
  const advisory = violationsWhere(claims, logsOnly).sort(byOrder);
  const violations = [...new Set([...blocking, ...advisory])].sort(byOrder);
  return { violations, blocking, advisory, claims, tally: tallyOf(claims) };
}

export const validateReply = (text: string, rules: ReplyRules): Violation[] =>
  checkReply(text, rules).violations;

function formViolations(text: string, rules: ReplyRules): Violation[] {
  if (!text.trim()) return [Violation.empty];
  const found = [
    text.length > MAX_CHARS ? Violation.tooLong : null,
    SYSTEM_MARKUP.test(text) ? Violation.systemMarkup : null,
    rules.forbiddenTerms.some((term) => termPattern(term).test(text))
      ? Violation.forbiddenTerm
      : null,
    givesConduct(text, rules.ownerCare) ? Violation.clinicalConduct : null,
    usesInternalTerm(text) ? Violation.internalTerm : null,
    asksWhichItem(text, rules) ? Violation.ambiguousReference : null,
    unasked(text, rules) ? Violation.unaskedPrice : null,
    wrongDeadline(text, rules.facts) ? Violation.wrongDeadline : null,
    deniesDay(text) ? Violation.deniedDay : null,
  ];
  return found.filter((violation) => violation !== null);
}

/**
 * H-233 (pilot, 21/12/2026): "PIX CONSULTA" on a Monday got "hoje não há atendimento", but the
 * professional had seen that patient that day. Never deny that a day has visits. H-244: a kind of
 * visit ("não temos atendimento domiciliar") is not a day.
 */
const DENIES_DAY =
  /\b(?:n[ãa]o\s+(?:h[áa]|tem|teremos|temos|haver[áa])|sem)\s+atendimentos?\b(?!\s+(?:de|sobre|por)\b)/gi;
const KIND_OF_VISIT =
  /^\s+(?:a domic[íi]lio|domiciliar|em casa|on-?line|remoto|virtual|infantil)\b/i;
const deniesDay = (text: string): boolean =>
  [...text.matchAll(DENIES_DAY)].some(
    ({ 0: denial, index }) => !KIND_OF_VISIT.test(text.slice(index + denial.length)),
  );

/** H-179: an amount in a reply to a person who never talked about price or payment. */
const unasked = (text: string, { patientText }: ReplyRules): boolean =>
  patientText !== undefined && centsIn(text).length > 0 && !talksAboutMoney(patientText);

/** H-163: a price in the reply for a reference that fits several listed items. */
const asksWhichItem = (text: string, { lastExchange }: ReplyRules): boolean =>
  lastExchange !== undefined && centsIn(text).length > 0 && ambiguousPriceReference(lastExchange);

/** FID-04: the reply decomposed into claims by today's extractors, each with its support. */
export function claimsOf(text: string, rules: ReplyRules): FoundClaim[] {
  return [
    ...priceClaims(text, rules),
    ...timeClaims(text, rules),
    ...slotClaims(text, rules),
    ...actionClaims(text, rules),
    ...paymentClaims(text),
    ...handoffClaims(text, rules.facts),
    ...linkClaims(text, rules.facts),
    ...paymentLinkClaims(text, rules.facts),
    ...contactClaims(text, rules.written),
    ...weekdayClaims(text, rules),
    ...replyClaims(text, rules),
  ];
}

/** Every amount written in a text, in cents. Also used to allow the owner's own knowledge base. */
export function centsIn(text: string): number[] {
  return moneyMatches(text).map(({ cents }) => cents);
}

/** H-95: "não conseguimos fazer por R$ 130,00" refuses the patient's offer; it is not a price. */
export function refusedCents(text: string, patientCents: readonly number[]): number[] {
  const patient = new Set(patientCents);
  return moneyMatches(text)
    .filter(({ cents, index }) => patient.has(cents) && DENIAL.test(clauseAt(text, index)))
    .map(({ cents }) => cents);
}

function priceClaims(text: string, rules: ReplyRules): FoundClaim[] {
  const values = centsIn(text);
  // H-112: "10% de desconto" is a discount claim; only the discount tool makes one true.
  const percents = discountPercentsIn(text).map(String);
  // H-88: only an amount a tool returned may be said; the sum to pay is not a price list.
  if (rules.pricesForbidden) {
    const deposit = new Set(rules.facts.cents);
    const priced = values.length || !REAIS.test(text) ? values.map(String) : [REAIS_VALUE];
    return [
      ...percents.map((percent) => forbidden(percent)),
      ...priced.map((value) => backed(Violation.forbiddenPrice, value, deposit.has(Number(value)))),
    ];
  }
  const toolCents = new Set(rules.facts.cents);
  // H-190: a conditional amount no tool returned is held back until the patient names its condition.
  const locked = lockedCents(rules.conditionalPrices ?? [], rules.patientText ?? '');
  const known = new Set([
    ...rules.catalogCents.filter((cents) => toolCents.has(cents) || !locked.has(cents)),
    ...toolCents,
  ]);
  const refused = new Set(refusedCents(text, rules.patientCents ?? []));
  const discounts = (rules.facts.percents ?? []).map(String);
  return [
    ...percents.map((p) => backed(Violation.unknownPrice, p, discounts.includes(p))),
    ...values.map((v) => backed(Violation.unknownPrice, String(v), known.has(v) || refused.has(v))),
  ];
}

const forbidden = (value: string) => backed(Violation.forbiddenPrice, value, false);

/** The URL comes only from the tool: any other booking link was made up. */
function linkClaims(text: string, facts: ToolFacts): FoundClaim[] {
  return [...text.matchAll(BOOKING_LINK)].map(([link]) =>
    backed(Violation.unknownLink, link, facts.links.includes(link)),
  );
}

/** H-210 (E): the same for the payment link; the tool's result is the only source. */
function paymentLinkClaims(text: string, facts: ToolFacts): FoundClaim[] {
  return [...text.matchAll(PAYMENT_LINK)].map(([link]) =>
    backed(Violation.unbackedPaymentLink, link, facts.links.includes(link)),
  );
}

function timeClaims(text: string, rules: ReplyRules): FoundClaim[] {
  const clock = timesIn(rules.now ?? '');
  const allowed = new Set([...rules.allowedTimes, ...rules.facts.times, ...clock]);
  const patient = new Set(rules.patientTimes);
  const fresh = consultedTimes(rules);
  // H-151: after a consult, an offered time must be one it returned, not just the hours.
  const known = (time: string, index: number) =>
    allowed.has(time) && (!fresh || fresh.has(time) || !offersAt(text, index));
  return timeMatches(text).map(({ time, index }) => {
    const clause = clauseAt(text, index);
    const excused = patient.has(time) && (DENIAL.test(clause) || checksIf(clause));
    return backed(Violation.unknownTime, time, known(time, index) || excused);
  });
}

/** H-95: a day with a time; the patient's own time may be denied or checked, as above. */
function slotClaims(text: string, rules: ReplyRules): FoundClaim[] {
  const clock = datedSlotsIn(rules.now ?? '');
  const known = [...(rules.knownSlots ?? []), ...(rules.facts.slots ?? []), ...clock];
  const patient = new Set(rules.patientTimes);
  const excused = (time: string, index: number) => {
    const clause = clauseAt(text, index);
    return patient.has(time) && (DENIAL.test(clause) || checksIf(clause));
  };
  return unknownSlots(text, known, excused).map((slot) =>
    backed(Violation.unknownSlot, slot, false),
  );
}

/** A check verb and then "se": "vou verificar se às 15h dá". */
function checksIf(clause: string): boolean {
  const verb = CHECK_VERB.exec(clause);
  return verb !== null && IF_WORD.test(clause.slice(verb.index));
}

/** The clause around a position: from the last break before it to the next break after it. */
function clauseAt(text: string, index: number): string {
  const head = text.slice(0, index).split(CLAUSE_BREAK).at(-1) ?? '';
  const tail = text.slice(index).split(CLAUSE_BREAK)[0] ?? '';
  return head + tail;
}
