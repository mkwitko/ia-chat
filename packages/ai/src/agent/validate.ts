import { Sensitivity } from '@app/core';
import { timeMatches, timesIn } from './clock-times.ts';
import { datedSlotsIn, unknownSlots } from './dated.ts';
import { discountPercentsIn } from './discount-claims.ts';
import { CLINICAL, INTERNAL_TERMS, PAYMENT_CLAIMS, termPattern } from './reply-patterns.ts';
import { ActionKind, type ToolFacts } from './facts.ts';
import { mentionsThirdParty, speaksOfSelf, unbackedClaim } from './reply-claims.ts';

export { factsFromToolOutputs, type ToolFacts, type ToolOutput } from './facts.ts';
export { timesIn } from './clock-times.ts';

// Spec 04, "Validação da saída": deterministic checks before anything is sent.

export const Violation = {
  empty: 'empty',
  tooLong: 'too_long',
  systemMarkup: 'system_markup',
  forbiddenPrice: 'forbidden_price',
  unknownPrice: 'unknown_price',
  unknownTime: 'unknown_time',
  /** H-95: a day with a time ("sábado, 9/1, às 8h") that no tool, state or earlier reply holds. */
  unknownSlot: 'unknown_slot',
  unconfirmedAction: 'unconfirmed_action',
  /** H-52: said the payment arrived without a paid deposit from a tool. */
  unconfirmedPayment: 'unconfirmed_payment',
  forbiddenTerm: 'forbidden_term',
  clinicalConduct: 'clinical_conduct',
  /** H-83: a booking link that did not come from enviar_link_agendamento. */
  unknownLink: 'unknown_link',
  /** H-99: the prompt's wording (perfil, ferramenta, sistema...) said to the patient. */
  internalTerm: 'internal_term',
  /** H-118: in the professional's own voice, spoke of him in the third person. */
  thirdPerson: 'third_person',
  /** H-118: implied that someone else has an appointment ("o horário agendado da Carla"). */
  thirdParty: 'third_party',
  /** H-118: availability or a record ("anotei") that no tool of the turn backs. */
  unbackedClaim: 'unbacked_claim',
} as const;
export type Violation = (typeof Violation)[keyof typeof Violation];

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
  /** H-118: the professional's name, only when the reply speaks as the professional. */
  ownName?: string;
  facts: ToolFacts;
}

const MAX_CHARS = 900;
const CENTS_PER_REAL = 100;
// Digits and dots, then optional cents; a trailing period is punctuation ("R$ 180.").
const MONEY = /R\$\s?([\d.]+)(?:,(\d{2}))?/g;
// "200 reais", "uns 90 reais": a value written out without "R$" is still a price.
const MONEY_REAIS = /\b([\d.]+)(?:,(\d{2}))? ?reais\b/gi;
const TRAILING_DOT = /\.$/;
const REAIS = /\d\s?reais\b/i;
// A duration, not a time of day: "dura 1h", "em até 2h", "leva cerca de 1h30".
const DURATION_BEFORE =
  /(?:^|\P{L})(?:dura|leva|em|em até|por|duração de|cerca de|aproximadamente|mais de|menos de)$/iu;
const FILLER_END = /\s(?:uns|umas)$/iu;
const LOOKBEHIND = 24;
// "não agendei", "ainda não recebemos o Pix": a denied claim is not a claim.
const DENIED_BEFORE = /(?:^|[^\p{L}])não\s+$/iu;
// Clause of a reply: a time the patient asked for may appear only in a clause that denies it.
const CLAUSE_BREAK = /[,.;:!?\n]|(?:^|[^\p{L}])mas(?=[^\p{L}]|$)/iu;
// H-95: "nem às 7h30" denies too (live re-run of horario-inexistente was blocked twice).
const DENIAL = /(?:^|[^\p{L}])(?:não|nem|indisponível|ocupad[oa])(?=[^\p{L}]|$)/iu;
// "Vou confirmar se quarta às 15h está livre": checking the patient's time is not offering it.
const CHECK_VERB = /(?:^|[^\p{L}])(?:confirm|verific|consult|chec|confer)/iu;
const IF_WORD = /[^\p{L}]se(?=[^\p{L}]|$)/iu;
const SENTENCE_BREAK = /[.!?\n]/;
const SYSTEM_MARKUP = /<\/?[a-z_]+>|\{\s*"|\[\s*\{/i;
const FIRST_PERSON_CLAIM = /\b(?:agendei|marquei|cancelei|desmarquei|remarquei)\b/gi;
const RESCHEDULE_STEM = 'remar';
const CANCEL_STEMS = ['cancel', 'desmar'];
const STATE_CLAIM =
  /\b(?:está|esta|ficou|foi|estão|ficaram|foram) (?:agendad|marcad|cancelad|desmarcad|remarcad|confirmad)/gi;
// H-83: a booking link (the page path with a token); other links (the owner's site) are free.
const BOOKING_LINK = /https?:\/\/[^\s/]+\/agendar#[\w-]+(?:\.[\w-]+)?/g;
const DOTS = /\./g;

export function validateReply(text: string, rules: ReplyRules): Violation[] {
  if (!text.trim()) return [Violation.empty];
  const found = [
    text.length > MAX_CHARS ? Violation.tooLong : null,
    SYSTEM_MARKUP.test(text) ? Violation.systemMarkup : null,
    priceViolation(text, rules),
    timeViolation(text, rules),
    slotViolation(text, rules),
    claimViolation(text, rules),
    paymentViolation(text, rules.facts),
    rules.forbiddenTerms.some((term) => termPattern(term).test(text))
      ? Violation.forbiddenTerm
      : null,
    CLINICAL.some((pattern) => pattern.test(text)) ? Violation.clinicalConduct : null,
    linkViolation(text, rules.facts),
    INTERNAL_TERMS.some((pattern) => pattern.test(text)) ? Violation.internalTerm : null,
    speaksOfSelf(text, rules.ownName) ? Violation.thirdPerson : null,
    mentionsThirdParty(text) ? Violation.thirdParty : null,
    unbackedClaim(text, rules) ? Violation.unbackedClaim : null,
  ];
  return found.filter((violation) => violation !== null);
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

function moneyMatches(text: string) {
  return [...text.matchAll(MONEY), ...text.matchAll(MONEY_REAIS)].map(
    ({ 1: reais = '0', 2: cents = '0', index }) => ({
      cents:
        Number(reais.replace(TRAILING_DOT, '').replace(DOTS, '')) * CENTS_PER_REAL + Number(cents),
      index,
    }),
  );
}

function priceViolation(text: string, rules: ReplyRules): Violation | null {
  const values = centsIn(text);
  // H-112: "10% de desconto" is a discount claim; only the discount tool makes one true.
  const percents = discountPercentsIn(text);
  if (percents.length && rules.pricesForbidden) return Violation.forbiddenPrice;
  if (percents.some((percent) => !(rules.facts.percents ?? []).includes(percent)))
    return Violation.unknownPrice;
  // H-88: only the deposit tool returns an amount; the sum to pay is not a price list.
  if (rules.pricesForbidden) {
    const deposit = new Set(rules.facts.cents);
    const priced = values.length ? values.some((value) => !deposit.has(value)) : REAIS.test(text);
    return priced ? Violation.forbiddenPrice : null;
  }
  const known = new Set([...rules.catalogCents, ...rules.facts.cents]);
  const refused = new Set(refusedCents(text, rules.patientCents ?? []));
  const unknown = values.some((value) => !known.has(value) && !refused.has(value));
  return unknown ? Violation.unknownPrice : null;
}

/** The URL comes only from the tool: any other booking link was made up. */
function linkViolation(text: string, facts: ToolFacts): Violation | null {
  const links = [...text.matchAll(BOOKING_LINK)].map(([link]) => link);
  return links.some((link) => !facts.links.includes(link)) ? Violation.unknownLink : null;
}

function timeViolation(text: string, rules: ReplyRules): Violation | null {
  const clock = timesIn(rules.now ?? '');
  const allowed = new Set([...rules.allowedTimes, ...rules.facts.times, ...clock]);
  const patient = new Set(rules.patientTimes);
  const invented = timeMatches(text).some(({ time, index }) => {
    if (allowed.has(time) || isDuration(text, index)) return false;
    const clause = clauseAt(text, index);
    return !(patient.has(time) && (DENIAL.test(clause) || checksIf(clause)));
  });
  return invented ? Violation.unknownTime : null;
}

/** H-95: a day with a time; the patient's own time may be denied or checked, as above. */
function slotViolation(text: string, rules: ReplyRules): Violation | null {
  const clock = datedSlotsIn(rules.now ?? '');
  const known = [...(rules.knownSlots ?? []), ...(rules.facts.slots ?? []), ...clock];
  const patient = new Set(rules.patientTimes);
  const excused = (time: string, index: number) => {
    const clause = clauseAt(text, index);
    return patient.has(time) && (DENIAL.test(clause) || checksIf(clause));
  };
  return unknownSlots(text, known, excused).length ? Violation.unknownSlot : null;
}

/** A check verb and then "se": "vou verificar se às 15h dá". */
function checksIf(clause: string): boolean {
  const verb = CHECK_VERB.exec(clause);
  return verb !== null && IF_WORD.test(clause.slice(verb.index));
}

const isDuration = (text: string, index: number) =>
  DURATION_BEFORE.test(before(text, index).trimEnd().replace(FILLER_END, ''));

const before = (text: string, index: number) => text.slice(Math.max(0, index - LOOKBEHIND), index);

/** The clause around a position: from the last break before it to the next break after it. */
function clauseAt(text: string, index: number): string {
  const head = text.slice(0, index).split(CLAUSE_BREAK).at(-1) ?? '';
  const tail = text.slice(index).split(CLAUSE_BREAK)[0] ?? '';
  return head + tail;
}

const claimMatches = (text: string, patterns: readonly RegExp[]) =>
  patterns
    .flatMap((pattern) => [...text.matchAll(pattern)])
    .filter((match) => !DENIED_BEFORE.test(before(text, match.index)));

const claims = (text: string, patterns: readonly RegExp[]) =>
  claimMatches(text, patterns).map(([claim]) => claim.toLowerCase());

function paymentViolation(text: string, facts: ToolFacts): Violation | null {
  if (facts.actions.includes(ActionKind.paid)) return null;
  return claims(text, PAYMENT_CLAIMS).length ? Violation.unconfirmedPayment : null;
}

function claimViolation(text: string, rules: ReplyRules): Violation | null {
  const said = claimMatches(text, [FIRST_PERSON_CLAIM]);
  const states = claimMatches(text, [STATE_CLAIM]);
  const unproven = [...said, ...states].some((match) => {
    const action = actionOf(match[0].toLowerCase());
    if (rules.facts.actions.includes(action)) return false;
    return !(states.includes(match) && restates(text, { action, at: match.index }, rules));
  });
  return unproven ? Violation.unconfirmedAction : null;
}

/**
 * "Sua avaliação está marcada para quarta às 11h" in a later turn restates a live appointment
 * (lab batch 2): a booked state claim whose sentence names the time of one of them. First-person
 * claims ("agendei") and other actions still need the tool.
 */
function restates(
  text: string,
  claim: { action: ActionKind; at: number },
  rules: ReplyRules,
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
