// H-118 (lab run 08/12/2026, A): the rule "ask once whether it is the first visit before the
// slots" (PLATFORM_RULES) lost to "be proactive" in 6 runs. consultar_horarios enforces it: for
// a newcomer nobody asked, another service waits for the question; after "é retorno", the
// first-visit service is refused. Only words of the conversation, nothing stored.

/** ponytail: the first-visit service is the one named so; a template flag if owners name it otherwise. */
// H-121: "Reavaliação" is a return service.
const FIRST_VISIT_SERVICE = /primeir|(?<!re)avalia/i;
// "retorno", "já vim", "não é a primeira": was here before. Spaces only, so "nao\né\nretorno"
// (a burst: "não [é primeira]", "é retorno") is not "não é retorno".
const NOT_FIRST = /n[ãa]o +(?:é +)?(?:a +)?(?:minha +)?primeira/i;
const NOT_RETURNING = /n[ãa]o +(?:é +)?(?:um +)?retorno/i;
// H-121: whole words ("as dores voltaram", "retornou" are no return); "já fiz quiropraxia" and
// anything said of another place ("em outra clínica") tell of treatment elsewhere.
const RETURNING = [
  /\bretorno\b/i,
  /j[áa]\s+(?:vim|fui|sou|consultei|estive|passei)\b/i,
  /\bvolt(?:ar|ando|ei)\b/i,
  NOT_FIRST,
];
const ELSEWHERE = /\boutr[oa]s?\b/i;
// "o primeiro horário" asks for the earliest slot; it says nothing of a first visit.
const FIRST_TIME = [
  /primeir[ao](?!\s+(?:hor|dia|data|vaga))/i,
  /nunca\s+(?:vim|fui|fiz|consultei|estive|passei)/i,
];
const any = (patterns: readonly RegExp[], text: string) =>
  patterns.some((pattern) => pattern.test(text));
const saysFirst = (text: string) =>
  (any(FIRST_TIME, text) && !NOT_FIRST.test(text)) || NOT_RETURNING.test(text);
const saysReturn = (text: string) =>
  any(RETURNING, text) && !NOT_RETURNING.test(text) && !ELSEWHERE.test(text);
const ASKED =
  /(?:primeira|1[ªa]) (?:vez|consulta|sess)|j[áa] (?:se )?(?:veio|esteve|consultou|fez|foi atendid|é paciente)/i;

export interface VisitSignals {
  /** What the person wrote in this conversation. */
  patient: readonly string[];
  /** What the replies said. */
  assistant: readonly string[];
  /** Any appointment on file, past or cancelled too. */
  booked: boolean;
}

interface NamedService {
  id: string;
  name: string;
}

const askFirst = (first: string) =>
  `Nada consultado. Antes de oferecer horários, pergunte em poucas palavras se é a primeira consulta (a primeira vez é ${first}); não cite horários nesta resposta. Se for a primeira vez, consulte ${first}.`;
const returning = (first: string) =>
  `Nada consultado. A pessoa disse que já veio: ${first} é só para a primeira vez. Consulte o serviço que ela pediu.`;
export const FIRST_VISIT_ERROR = 'primeira_vez';

/** The instruction for the model instead of slots, or null to consult. */
export function firstVisitRefusal(
  services: readonly NamedService[],
  requestedId: string,
  signals: VisitSignals,
): string | null {
  const firsts = services.filter((service) => FIRST_VISIT_SERVICE.test(service.name));
  const [first] = firsts;
  if (!first || firsts.length === services.length || signals.booked) return null;
  const isFirst = firsts.some((service) => service.id === requestedId);
  const saidFirst = signals.patient.some(saysFirst);
  const saidReturn = signals.patient.some(saysReturn);
  if (isFirst) return saidReturn && !saidFirst ? returning(first.name) : null;
  if (saidFirst || saidReturn || signals.assistant.some((text) => ASKED.test(text))) return null;
  return askFirst(first.name);
}
