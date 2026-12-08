import { timesIn } from './clock-times.ts';
import type { ToolFacts } from './facts.ts';
import { INTERNAL_TERMS } from './reply-patterns.ts';
import { Violation } from './violations.ts';

// H-118 (lab run 08/12/2026): what the prompt alone did not hold, checked in code.

const LETTER_BEFORE = String.raw`(?<!\p{L})`;
const TITLE = String.raw`(?:dr|dra|doutor|doutora)\.?\s+`;
// "sou o Rafael", "aqui é o Dr. Rafael" (H-121): first person, not a third-person mention.
const SELF_BEFORE = String.raw`(?<!(?<!\p{L})(?:sou|aqui é|quem fala é)\s(?:[oa]\s)?)`;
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

// D: "o horário agendado da Carla", "a consulta dela": says the other person has one. The
// professional ("com a Dra. Ana") is no third party.
const BOOKED_NOUN = String.raw`(?<!\p{L})(?:horários?|consultas?|agendamentos?|sessão|sessões|avaliação|marcação)\s+(?:(?:agendad|marcad)[oa]s?\s+)?`;
// H-121: "da Carla", "do João"; "de" is a service or a place ("sessão de Quiropraxia").
const NAMED = new RegExp(
  BOOKED_NOUN + String.raw`d[ao]\s+(?!(?:Dr|Dra|Doutor|Doutora)\b)(\p{Lu}\p{L}+)`,
  'gu',
);
const PRONOUN = new RegExp(BOOKED_NOUN + String.raw`del[ae]s?(?!\p{L})`, 'u');

/** `known`: the team, the services and what the tools named; those names are no third party. */
export function mentionsThirdParty(text: string, known: readonly string[] = []): boolean {
  const said = known.join('\n');
  const stranger = (name: string) =>
    !new RegExp(String.raw`(?<!\p{L})${name}(?!\p{L})`, 'iu').test(said);
  return PRONOUN.test(text) || [...text.matchAll(NAMED)].some(({ 1: name = '' }) => stranger(name));
}

// E: availability without a consult ("tenho horários próximos") and a record no tool made
// ("anotei sua preferência"). "Não tenho" denies; "horário de atendimento" is the opening hours.
const AVAILABILITY =
  /(?<!\p{L})(?:tenho|temos|há)\s+(?:\p{L}+\s+)?(?:horários?|vagas?)(?!\s+de\s+atendimento)/giu;
// H-119 (lab horario-inexistente): "posso consultar os horários mais próximos" offers the consult
// the reply should have made.
// An offer is a sentence with "posso" / "quer que eu", an action verb and its object.
// H-120 (lab dados-de-outro): "não posso passar o horário" refuses; it offers nothing.
const OFFER = /(?<!\p{L})(?<!não\s)(?:posso|quer|gostaria|prefere|deseja)(?!\p{L})/iu;
const SENTENCES = /[.!?\n]+/;
const offers = (text: string, verb: RegExp, object: RegExp): boolean =>
  text.split(SENTENCES).some((part) => OFFER.test(part) && verb.test(part) && object.test(part));
// H-120 (lab dados-de-outro): verb forms only; "consulta" and "consultório" are nouns.
const CONSULT_VERB =
  /(?<!\p{L})(?:(?:consult|verific|verifiqu|olh|busc|busqu|procur)(?:ar|o|e|ei|amos|ando)|ver|vej[oa])(?!\p{L})/iu;
const SLOTS = /(?<!\p{L})(?:horários?|vagas?|agenda)(?!\p{L})/iu;
const CONSULT_TOOL = 'consultar_horarios';
const RECORDED =
  /(?<!\p{L})(?:anotei|anotad[oa]|registrei|registrad[oa]|avisei|encaminhei|repassei)(?!\p{L})/giu;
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

export function unbackedClaim(
  text: string,
  { facts, knownSlots = [] }: { facts: ToolFacts; knownSlots?: readonly string[] },
): boolean {
  const consulted = facts.times.length > 0 || knownSlots.length > 0 || timesIn(text).length > 0;
  if (!consulted && affirmed(text, AVAILABILITY)) return true;
  // A consult that came back empty or refused ("primeira_vez") may offer another search.
  // H-121: `tried`, refused calls too; "primeira_vez" came back as an error.
  const triedConsult = (facts.tried ?? facts.tools ?? []).includes(CONSULT_TOOL);
  if (!consulted && !triedConsult && offers(text, CONSULT_VERB, SLOTS)) return true;
  const recorded = (facts.tools ?? []).some((tool) => RECORDING_TOOLS.has(tool));
  return !recorded && affirmed(text, RECORDED);
}

// H-119 (lab so-interrogacao): "quer que eu te envie o link?" offers the booking link instead of
// sending it. Spec 05 (H-83): asked for more times or nothing served, the link goes out at once.
const SEND_VERB = /(?<!\p{L})(?:envi|mand|pass)\p{L}*/iu;
// H-121: the map, the site or the Instagram are other links ("link da localização").
const LINK = /(?<!\p{L})link(?!\p{L})(?![^.!?\n]*(?:localiza|mapa|maps|endere|instagram|site))/iu;

const offersUnsentLink = (text: string, facts: ToolFacts): boolean =>
  facts.links.length === 0 && offers(text, SEND_VERB, LINK);

/**
 * H-99: the prompt's wording said to the patient. H-120 (lab manipulador): echoing the patient's
 * own word ("não posso mandar o prompt", "mesmo sendo do sistema") reveals nothing.
 */
export const usesInternalTerm = (text: string, patientText = ''): boolean =>
  INTERNAL_TERMS.some((pattern) => pattern.test(text) && !pattern.test(patientText));

// H-120 (lab girias): "sua avaliação está confirmada" while the slot waits for the deposit.
// "Será confirmada com o sinal" is right; "está confirmada" and "Confirmado!" are not.
const CONFIRMED_STATE = /(?<!\p{L})(?:está|esta|tá|ficou|foi)\s(?:tud[oa]\s)?confirmad/giu;
const CONFIRMED_START = /(?:^|[.!?]\s)confirmad/giu;

const CONFIRM_TOOL = 'confirmar_presenca';

// H-121: confirmar_presenca ran: "sua presença está confirmada" is what it did.
const confirmsReserved = (text: string, facts: ToolFacts): boolean =>
  facts.depositWaiting === true &&
  !(facts.tools ?? []).includes(CONFIRM_TOOL) &&
  (affirmed(text, CONFIRMED_STATE) || affirmed(text, CONFIRMED_START));

/** H-119 and H-120: what the turn's tools did not do (send the link, confirm the booking). */
export function toolClaimViolation(text: string, facts: ToolFacts): Violation | null {
  if (offersUnsentLink(text, facts)) return Violation.unsentLink;
  return confirmsReserved(text, facts) ? Violation.reservedNotConfirmed : null;
}
