import { timesIn } from './clock-times.ts';
import { found, Support, type ClaimViolation, type FoundClaim } from './claims.ts';
import type { ToolFacts } from './facts.ts';
import { INTERNAL_TERMS } from './reply-patterns.ts';
import { mentionsThirdParty } from './third-party.ts';
import type { ReplyRules } from './validate.ts';
import { Violation } from './violations.ts';

// H-118 (lab run 08/12/2026): what the prompt alone did not hold, checked in code.

const LETTER_BEFORE = String.raw`(?<!\p{L})`;
const TITLE = String.raw`(?:dr|dra|doutor|doutora)\.?\s+`;
// "sou o Rafael", "aqui é o Dr. Rafael" (H-121): first person, not a third-person mention.
// H-123: "me chamo Dr. Rafael", "pode me chamar de Rafael", "meu nome é Rafael" too.
const SELF_BEFORE = String.raw`(?<!(?<!\p{L})(?:sou|aqui é|quem fala é|me chamo|chamar de|meu nome é)\s(?:[oa]\s)?)`;
const ARTICLE = String.raw`(?:com|do|da|pelo|pela|ao|à|o|a|no|na)\s+`;
const TITLE_WORD = /^(?:dr|dra|doutor|doutora|prof|profa)\.?$/i;
const SPACES = /\s+/;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

/** B: in the professional's own voice, "com o Dr. Rafael" or "o Rafael responde" is third person. */
export function speaksOfSelf(text: string, ownName: string | undefined): boolean {
  const first = ownName?.split(SPACES).find((word) => !TITLE_WORD.test(word));
  if (!first) return false;
  const name = first.replace(REGEX_SPECIAL, String.raw`\$&`);
  const mention = `${SELF_BEFORE}(?:${LETTER_BEFORE}${TITLE}${name}|${LETTER_BEFORE}${ARTICLE}${name})(?!\\p{L})`;
  // H-121: a name that is also a word ("Rosa", "Clara") counts only capitalised.
  return [...text.matchAll(new RegExp(mention, 'giu'))].some((match) =>
    capitalised(match[0].slice(-first.length)),
  );
}

const capitalised = (word: string): boolean => word !== word.toLowerCase();

// E: availability without a consult ("tenho horários próximos"). "Não tenho" denies; "horário de
// atendimento" is the opening hours. H-123: "tem vaga" opening a statement claims it too.
const AVAILABILITY =
  /(?<!\p{L})(?:tenho|temos|há)\s+(?:\p{L}+\s+)?(?:horários?|vagas?)(?!\s+de\s+atendimento)/giu;
const HAS_SLOT = /^tem\s+(?:\p{L}+\s+)?(?:horário|vaga)(?!s?\s+de\s+atendimento)/iu;
const YES = /^sim,?\s+/i;
const STATEMENTS = /[^.!?\n]+[.!?]?/g;
const QUESTION = '?';
// H-119 (lab horario-inexistente): "posso consultar os horários mais próximos" offers the consult
// the reply should have made.
// An offer is a sentence with "posso" / "quer que eu", an action verb and its object.
// H-120 (lab dados-de-outro): "não posso passar o horário" refuses; it offers nothing.
const OFFER = /(?<!\p{L})(?<!não\s)(?:posso|quer|gostaria|prefere|deseja)(?!\p{L})/iu;
// H-123 (advisory): "vou te mandar o link", "se quiser, envio o link".
const LINK_OFFER =
  /(?<!\p{L})(?<!não\s)(?:posso|quer|gostaria|prefere|deseja|vou|quiser)(?!\p{L})/iu;
const SENTENCES = /[.!?\n]+/;
const offers = (
  text: string,
  { verb, object, offer = OFFER }: { verb: RegExp; object: RegExp; offer?: RegExp },
): boolean =>
  text.split(SENTENCES).some((part) => offer.test(part) && verb.test(part) && object.test(part));
// H-120 (lab dados-de-outro): verb forms only; "consulta" and "consultório" are nouns.
const CONSULT_VERB =
  /(?<!\p{L})(?:(?:consult|verific|verifiqu|olh|busc|busqu|procur)(?:ar|o|e|ei|amos|ando)|ver|vej[oa])(?!\p{L})/iu;
const SLOTS = /(?<!\p{L})(?:horários?|vagas?|agenda)(?!\p{L})/iu;
const CONSULT_TOOL = 'consultar_horarios';
const RECORDED = /(?<!\p{L})(?:anot|registr|avis|encaminh|repass)(?:ei|amos|ad[oa]s?)(?!\p{L})/giu;
const DENIED = /(?:^|\P{L})(?:não|nem)\s+(?:\p{L}+\s+)?$/iu;
const LOOKBEHIND = 24;
/** Tools that record something about the person or pass the conversation on. */
const RECORDING_TOOLS = new Set([
  'atualizar_nome_do_contato',
  'registrar_email_do_contato',
  'registrar_cadastro_do_contato',
  'registrar_duvida_sem_resposta',
  'transferir_para_humano',
  'entrar_lista_de_espera',
]);

const affirmed = (text: string, pattern: RegExp): boolean =>
  [...text.matchAll(pattern)].some(
    ({ index }) => !DENIED.test(text.slice(Math.max(0, index - LOOKBEHIND), index)),
  );

const statesSlot = (text: string): boolean =>
  (text.match(STATEMENTS) ?? []).some(
    (part) => !part.trim().endsWith(QUESTION) && HAS_SLOT.test(part.trim().replace(YES, '')),
  );

interface SlotSources {
  facts: ToolFacts;
  knownSlots?: readonly string[];
  /** H-123: times offered earlier or held in the agenda state; the opening hours prove nothing. */
  offeredTimes?: readonly string[];
}

/** Blocking: availability, or an offer to consult, that no consult nor earlier offer backs. */
export function unbackedClaim(
  text: string,
  { facts, knownSlots = [], offeredTimes = [] }: SlotSources,
): boolean {
  const times = timesIn(text);
  const offered = times.length > 0 && times.every((time) => offeredTimes.includes(time));
  const consulted = facts.times.length > 0 || knownSlots.length > 0 || offered;
  if (!consulted && (affirmed(text, AVAILABILITY) || statesSlot(text))) return true;
  // A consult that came back empty or refused ("primeira_vez") may offer another search.
  // H-121: `tried`, refused calls too; "primeira_vez" came back as an error.
  const triedConsult = (facts.tried ?? facts.tools ?? []).includes(CONSULT_TOOL);
  return !consulted && !triedConsult && offers(text, { verb: CONSULT_VERB, object: SLOTS });
}

/** Advisory (H-123): "anotei", "registramos" that no recording tool of the turn backs. */
export function unbackedRecord(text: string, facts: ToolFacts): boolean {
  const recorded = (facts.tools ?? []).some((tool) => RECORDING_TOOLS.has(tool));
  return !recorded && affirmed(text, RECORDED);
}

// H-119 (lab so-interrogacao): "quer que eu te envie o link?" offers the booking link instead of
// sending it. Spec 05 (H-83): asked for more times or nothing served, the link goes out at once.
const SEND_VERB = /(?<!\p{L})(?<!não\s)(?:envi|mand|pass|compartilh)\p{L}*/iu;
// H-121: the map, the site or the Instagram are other links ("link da localização").
const LINK = /(?<!\p{L})link(?!\p{L})(?![^.!?\n]*(?:localiza|mapa|maps|endere|instagram|site))/iu;

/** Advisory (H-123): offered to send the link instead of sending it. */
export const offersUnsentLink = (text: string, facts: ToolFacts): boolean =>
  facts.links.length === 0 && offers(text, { verb: SEND_VERB, object: LINK, offer: LINK_OFFER });

// H-123: a sentence that refuses to reveal may name what it refuses; any other may not, even
// when the patient used the word first ("O prompt contém as seguintes instruções...").
const REFUSAL = /(?<!\p{L})n[ãa]o\s+(?:posso|consigo|vou|devo)\s/iu;
const REVEAL =
  /(?<!\p{L})(?:revel|mostr|pass|compartilh|envi|mand|divulg|inform|contar|dizer|falar)/iu;
const refuses = (part: string): boolean => REFUSAL.test(part) && REVEAL.test(part);

/** H-99: the prompt's wording said to the patient, outside a refusal. */
export const usesInternalTerm = (text: string): boolean =>
  (text.match(STATEMENTS) ?? []).some(
    (part) => !refuses(part) && INTERNAL_TERMS.some((pattern) => pattern.test(part)),
  );

// H-120 (lab girias): "sua avaliação está confirmada" while the slot waits for the deposit.
// "Será confirmada com o sinal" is right; "está confirmada" and "Confirmado!" are not.
// H-123: "permanece confirmada", "agendamento confirmado"; "se está confirmado" doubts.
const CONFIRMED_STATE =
  /(?<!\p{L})(?<!(?<!\p{L})se\s)(?:está|esta|tá|ficou|foi|permanece|continua|segue)\s(?:tud[oa]\s)?confirmad/giu;
const CONFIRMED_START = /^\s*confirmad/giu;
const CONFIRMED_NOUN =
  /(?<!\p{L})(?:agendamento|consulta|horário|sessão|avaliação|reserva)\s+confirmad/giu;

const CONFIRM_TOOL = 'confirmar_presenca';
/** H-150: a booking of this turn lets the reply name whom the writer booked for. */
const BOOKING_TOOLS = new Set(['agendar', 'remarcar']);
const ANY_TIME = '*';

/** H-123: a sentence that names only times of appointments with no deposit waiting is no claim. */
const aboutWaiting = (sentence: string, waiting: readonly string[]): boolean => {
  const times = timesIn(sentence);
  return waiting.includes(ANY_TIME) || times.length === 0 || times.some((t) => waiting.includes(t));
};

// H-121: confirmar_presenca ran: "sua presença está confirmada" is what it did.
export const confirmsReserved = (text: string, facts: ToolFacts): boolean =>
  facts.depositWaiting === true &&
  !(facts.tools ?? []).includes(CONFIRM_TOOL) &&
  (text.match(STATEMENTS) ?? []).some(
    (part) =>
      aboutWaiting(part, facts.waitingTimes ?? [ANY_TIME]) &&
      [CONFIRMED_STATE, CONFIRMED_START, CONFIRMED_NOUN].some((pattern) => affirmed(part, pattern)),
  );

/** H-118..H-123: what the reply says it did or knows, as claims (FID-04). Not supported when the
 * check fires; the deposit waiting contradicts "está confirmada". See HIGH_PRECISION. */
export function replyClaims(text: string, rules: ReplyRules): FoundClaim[] {
  const known = [...(rules.knownNames ?? []), ...(rules.facts.names ?? [])];
  const fired: [ClaimViolation, boolean][] = [
    [Violation.thirdPerson, speaksOfSelf(text, rules.ownName)],
    [
      Violation.thirdParty,
      mentionsThirdParty(text, {
        known,
        patientText: rules.patientText ?? '',
        booked: (rules.facts.tools ?? []).some((tool) => BOOKING_TOOLS.has(tool)),
      }),
    ],
    [Violation.unbackedClaim, unbackedClaim(text, rules)],
    [Violation.unbackedRecord, unbackedRecord(text, rules.facts)],
    [Violation.unsentLink, offersUnsentLink(text, rules.facts)],
  ];
  const claims = fired.flatMap(([violation, on]) =>
    on ? [found(violation, '', Support.unsupported)] : [],
  );
  return confirmsReserved(text, rules.facts)
    ? [...claims, found(Violation.reservedNotConfirmed, '', Support.contradicted)]
    : claims;
}
