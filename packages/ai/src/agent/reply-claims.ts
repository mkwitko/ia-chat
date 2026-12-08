import { timesIn } from './clock-times.ts';
import type { ToolFacts } from './facts.ts';

// H-118 (lab run 08/12/2026): what the prompt alone did not hold, checked in code.

const LETTER_BEFORE = String.raw`(?<!\p{L})`;
const TITLE = String.raw`(?:dr|dra|doutor|doutora)\.?\s+`;
// "sou o Rafael", "sou o Dr. Rafael": first person, not a third-person mention.
const SELF_BEFORE = String.raw`(?<!\bsou\s(?:[oa]\s)?)`;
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
  return new RegExp(mention, 'iu').test(text);
}

// D: "o horário agendado da Carla", "a consulta dela": says the other person has one. The
// professional ("com a Dra. Ana") is no third party.
const BOOKED_NOUN = String.raw`(?<!\p{L})(?:horários?|consultas?|agendamentos?|sessão|sessões|avaliação|marcação)\s+(?:(?:agendad|marcad)[oa]s?\s+)?`;
const NAMED = String.raw`d[aeo]\s+(?!(?:Dr|Dra|Doutor|Doutora)\b)\p{Lu}\p{L}+`;
const THIRD_PARTY = [
  new RegExp(BOOKED_NOUN + NAMED, 'u'),
  new RegExp(BOOKED_NOUN + String.raw`del[ae]s?(?!\p{L})`, 'u'),
];

export const mentionsThirdParty = (text: string): boolean =>
  THIRD_PARTY.some((pattern) => pattern.test(text));

// E: availability without a consult ("tenho horários próximos") and a record no tool made
// ("anotei sua preferência"). "Não tenho" denies; "horário de atendimento" is the opening hours.
const AVAILABILITY =
  /(?<!\p{L})(?:tenho|temos|há)\s+(?:\p{L}+\s+)?(?:horários?|vagas?)(?!\s+de\s+atendimento)/giu;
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
  const recorded = (facts.tools ?? []).some((tool) => RECORDING_TOOLS.has(tool));
  return !recorded && affirmed(text, RECORDED);
}

// H-119 (lab so-interrogacao): "quer que eu te envie o link?" offers the booking link instead of
// sending it. Spec 05 (H-83): asked for more times or nothing served, the link goes out at once.
const LINK_OFFER =
  /(?<!\p{L})(?:quer|posso|gostaria|prefere|deseja)(?!\p{L})[^.!?\n]{0,40}(?<!\p{L})(?:envi|mand|pass)\p{L}*[^.!?\n]{0,20}(?<!\p{L})link(?!\p{L})/iu;

export const offersUnsentLink = (text: string, facts: ToolFacts): boolean =>
  facts.links.length === 0 && LINK_OFFER.test(text);
