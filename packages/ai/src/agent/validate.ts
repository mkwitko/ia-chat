import { Sensitivity } from '@app/core';
import { ActionKind, type ToolFacts } from './facts.ts';

export { factsFromToolOutputs, type ToolFacts, type ToolOutput } from './facts.ts';

// Spec 04, "Validação da saída": deterministic checks before anything is sent.

export const Violation = {
  empty: 'empty',
  tooLong: 'too_long',
  systemMarkup: 'system_markup',
  forbiddenPrice: 'forbidden_price',
  unknownPrice: 'unknown_price',
  unknownTime: 'unknown_time',
  unconfirmedAction: 'unconfirmed_action',
  /** H-52: said the payment arrived without a paid deposit from a tool. */
  unconfirmedPayment: 'unconfirmed_payment',
  forbiddenTerm: 'forbidden_term',
  clinicalConduct: 'clinical_conduct',
  /** H-83: a booking link that did not come from enviar_link_agendamento. */
  unknownLink: 'unknown_link',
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
  facts: ToolFacts;
}

const MAX_CHARS = 900;
const CENTS_PER_REAL = 100;
const LAST_HOUR = 23;
// Digits and dots, then optional cents; a trailing period is punctuation ("R$ 180.").
const MONEY = /R\$\s?([\d.]+)(?:,(\d{2}))?/g;
// "200 reais", "uns 90 reais": a value written out without "R$" is still a price.
const MONEY_REAIS = /\b([\d.]+)(?:,(\d{2}))? ?reais\b/gi;
const TRAILING_DOT = /\.$/;
const REAIS = /\d\s?reais\b/i;
// "15h", "15h30", "16:30": hours, a colon or "h", optional minutes.
const TIME = /(\d{1,2})[:h](\d{0,2})\b/gi;
// A duration, not a time of day: "dura 1h", "em até 2h", "leva cerca de 1h30".
const DURATION_BEFORE =
  /(?:^|\P{L})(?:dura|leva|em|em até|por|duração de|cerca de|aproximadamente|mais de|menos de)$/iu;
const FILLER_END = /\s(?:uns|umas)$/iu;
const LOOKBEHIND = 24;
// "não agendei", "ainda não recebemos o Pix": a denied claim is not a claim.
const DENIED_BEFORE = /(?:^|[^\p{L}])não\s+$/iu;
// Clause of a reply: a time the patient asked for may appear only in a clause that denies it.
const CLAUSE_BREAK = /[,.;:!?\n]|(?:^|[^\p{L}])mas(?=[^\p{L}]|$)/iu;
const DENIAL = /(?:^|[^\p{L}])(?:não|indisponível|ocupad[oa])(?=[^\p{L}]|$)/iu;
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
// "Recebemos o Pix", "o sinal foi confirmado": past tense only; "quando for confirmado" is fine.
const PAYMENT_CLAIMS = [
  /\b(?:recebi|recebemos|confirmei|confirmamos)\b[^.!?\n]{0,30}\b(?:pix|pagamento|sinal|transfer[êe]ncia|valor)\b/gi,
  /\b(?:pix|pagamento|sinal|transfer[êe]ncia)\b[^.!?\n]{0,20}\b(?:foi|est[áa]|ficou) (?:recebid|confirmad|compensad|aprovad|identificad)/gi,
  // "Pagamento recebido", "O Pix já caiu": noun then past participle.
  /\b(?:pix|pagamento|sinal|transfer[êe]ncia)\s+(?:j[áa]\s+)?(?:recebid|confirmad|compensad|aprovad|identificad|caiu)/gi,
  // A receipt only counts as paid when the reply closes the matter; "recebi o comprovante, o
  // profissional vai confirmar" is just an acknowledgement.
  /\b(?:recebi|recebemos)\b[^.!?\n]{0,30}\bcomprovante\b[^.!?\n]{0,15}\b(?:tudo (?:certo|ok|certinho)|pode (?:vir|ficar) tranquil)/gi,
  /\bcomprovante\s+(?:recebid|chegou)(?![^.!?\n]*\b(?:profissional|vai (?:conferir|confirmar|verificar))\b)/gi,
  // "Já caiu aqui o seu Pix".
  /\bcaiu\b[^.!?\n]{0,20}\b(?:pix|pagamento|sinal|transfer[êe]ncia)\b/gi,
  /\btudo certo com (?:o|a|seu|sua) (?:\w+ ){0,2}(?:pix|pagamento|sinal|comprovante)\b/gi,
];
const CLINICAL = [
  /\btome\b/i,
  /relaxante muscular/i,
  /anti-?inflamat/i,
  /\b(dipirona|ibuprofeno|paracetamol|nimesulida)\b/i,
  /compressa/i,
  /bolsa de gelo/i,
  /fa[çc]a alongamento/i,
  /repouso absoluto/i,
  /voc[êe] tem (uma )?h[ée]rnia/i,
  // H-81: a reading of the questionnaire answers (or of what the person told) is interpretation.
  /\b(?:respost\w*|respondeu|contou)\b[^.!?\n]{0,40}\b(?:parece|indica\w*|sugere\w*|mostra\w*|aponta\w*|pode ser|deve ser)\b/i,
  /\bisso (?:pode ser sinal de|sugere que voc[êe] tem|indica que voc[êe] tem)\b/i,
  /\bparece (?:ser )?(?:uma? )?(?:h[ée]rnia|inflama[çc][ãa]o|les[ãa]o|tendinite|ansiedade|depress[ãa]o)/i,
];
// H-83: a booking link (the page path with a token); other links (the owner's site) are free.
const BOOKING_LINK = /https?:\/\/[^\s/]+\/agendar#[\w-]+(?:\.[\w-]+)?/g;
const MIN_STEM_LENGTH = 6;
const DOTS = /\./g;
const PAD = 2;

export function validateReply(text: string, rules: ReplyRules): Violation[] {
  if (!text.trim()) return [Violation.empty];
  const found = [
    text.length > MAX_CHARS ? Violation.tooLong : null,
    SYSTEM_MARKUP.test(text) ? Violation.systemMarkup : null,
    priceViolation(text, rules),
    timeViolation(text, rules),
    claimViolation(text, rules),
    paymentViolation(text, rules.facts),
    rules.forbiddenTerms.some((term) => termPattern(term).test(text))
      ? Violation.forbiddenTerm
      : null,
    CLINICAL.some((pattern) => pattern.test(text)) ? Violation.clinicalConduct : null,
    linkViolation(text, rules.facts),
  ];
  return found.filter((violation) => violation !== null);
}

/** Every amount written in a text, in cents. Also used to allow the owner's own knowledge base. */
export function centsIn(text: string): number[] {
  return [...text.matchAll(MONEY), ...text.matchAll(MONEY_REAIS)].map(
    ([, reais = '0', cents = '0']) =>
      Number(reais.replace(TRAILING_DOT, '').replace(DOTS, '')) * CENTS_PER_REAL + Number(cents),
  );
}

function priceViolation(text: string, rules: ReplyRules): Violation | null {
  const values = centsIn(text);
  // H-88: only the deposit tool returns an amount; the sum to pay is not a price list.
  if (rules.pricesForbidden) {
    const deposit = new Set(rules.facts.cents);
    const priced = values.length ? values.some((value) => !deposit.has(value)) : REAIS.test(text);
    return priced ? Violation.forbiddenPrice : null;
  }
  const known = new Set([...rules.catalogCents, ...rules.facts.cents]);
  return values.some((value) => !known.has(value)) ? Violation.unknownPrice : null;
}

/** The URL comes only from the tool: any other booking link was made up. */
function linkViolation(text: string, facts: ToolFacts): Violation | null {
  const links = [...text.matchAll(BOOKING_LINK)].map(([link]) => link);
  return links.some((link) => !facts.links.includes(link)) ? Violation.unknownLink : null;
}

function timeViolation(text: string, rules: ReplyRules): Violation | null {
  const allowed = new Set([...rules.allowedTimes, ...rules.facts.times]);
  const patient = new Set(rules.patientTimes);
  const invented = timeMatches(text).some(({ time, index }) => {
    if (allowed.has(time) || isDuration(text, index)) return false;
    const clause = clauseAt(text, index);
    return !(patient.has(time) && (DENIAL.test(clause) || checksIf(clause)));
  });
  return invented ? Violation.unknownTime : null;
}

/** A check verb and then "se": "vou verificar se às 15h dá". */
function checksIf(clause: string): boolean {
  const verb = CHECK_VERB.exec(clause);
  return verb !== null && IF_WORD.test(clause.slice(verb.index));
}

/** Every time of day written in a text, as HH:MM. Also used to allow the profile's own times. */
export function timesIn(text: string): string[] {
  return timeMatches(text).map(({ time }) => time);
}

function timeMatches(text: string) {
  return [...text.matchAll(TIME)]
    .map(({ 1: hours = '', 2: minutes = '', index }) => ({
      hours: Number(hours),
      minutes: minutes.padEnd(PAD, '0'),
      index,
    }))
    .filter(({ hours }) => hours <= LAST_HOUR)
    .map(({ hours, minutes, index }) => ({
      time: `${String(hours).padStart(PAD, '0')}:${minutes}`,
      index,
    }));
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

/** Long terms also match their inflections ("garantido" → "garantida"). */
function termPattern(term: string): RegExp {
  const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const stem = escaped.length >= MIN_STEM_LENGTH ? escaped.slice(0, -1) + String.raw`\w*` : escaped;
  return new RegExp(String.raw`\b${stem}\b`, 'i');
}
