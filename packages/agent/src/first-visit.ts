// H-118 (lab run 08/12/2026, A): the rule "ask once whether it is the first visit before the
// slots" (PLATFORM_RULES) lost to "be proactive" in 6 runs. consultar_horarios enforces it: for
// a newcomer nobody asked, another service waits for the question; after "é retorno", the
// first-visit service is refused. Only words of the conversation, nothing stored.

/** ponytail: the first-visit service is the one named so; a template flag if owners name it otherwise. */
// H-121, H-123: "Reavaliação", "Avaliação de retorno", "Avaliação periódica" are no first visit;
// a name that says "primeira" or "inicial" wins over a plain "Avaliação".
const FIRST_VISIT_SERVICE = /primeir|avalia/i;
const NOT_FIRST_SERVICE = /reavalia|retorno|peri[óo]dic|manuten|acompanha/i;
const TIGHT_FIRST_SERVICE = /primeir|inicial/i;
// "retorno", "já vim", "não é a primeira": was here before. Spaces only, so "nao\né\nretorno"
// (a burst: "não [é primeira]", "é retorno") is not "não é retorno".
const NOT_FIRST = /n[ãa]o +(?:é +)?(?:a +)?(?:minha +)?primeira/i;
const NOT_RETURNING = /n[ãa]o +(?:é +)?(?:um +)?retorno/i;
// H-149: what one comes back to: the treatment or the clinic, never just the chat.
const CARE = '(?:consult|tratament|sess|cl[íi]nic|quiropra|atendiment|me\\s+consultar)';
// H-121: whole words ("as dores voltaram", "retornou" are no return); "já fiz quiropraxia" and
// anything said of another place ("em outra clínica") tell of treatment elsewhere.
const RETURNING = [
  /\bretorno\b/i,
  /j[áa]\s+(?:vim|fui|sou|consultei|estive|passei)\b/i,
  // H-149: "voltar" yes, but not "voltar a sentir/doer" (a symptom); "voltei", "voltando" only
  // with a place or the treatment ("voltei aí", "voltando pro tratamento"): bare, it is the chat.
  /\bvoltar\b(?!\s+a\s+(?:sentir|doer|ter|incomodar|piorar|travar))/i,
  /\bvolt(?:ei|ando)\s+(?:a[ií]|l[áa])(?!\w)/i,
  new RegExp(String.raw`\bvolt(?:ei|ando)\s+(?:pr[oa]|para|ao|[àa])\s+(?:[oa]\s+)?${CARE}`, 'i'),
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
  /** Any appointment on file, past or cancelled too, or marked as a client (H-283). */
  booked: boolean;
}

interface NamedService {
  id: string;
  name: string;
}

const askFirst = (first: string) =>
  `Nada consultado. Antes de oferecer horários, pergunte em poucas palavras se é a primeira consulta (a primeira vez é ${first}); não cite horários nesta resposta. Se for a primeira vez, consulte ${first}.`;
const firstVisit = (first: string) =>
  `Nada consultado. A pessoa vem pela primeira vez (ou não respondeu se já veio): consulte ${first} e ofereça esses horários, sem perguntar de novo.`;
const returning = (first: string) =>
  `Nada consultado. A pessoa disse que já veio: ${first} é só para a primeira vez. Consulte o serviço que ela pediu.`;
export const FIRST_VISIT_ERROR = 'primeira_vez';

/** The instruction for the model instead of slots, or null to consult. */
export function firstVisitRefusal(
  services: readonly NamedService[],
  requestedId: string,
  signals: VisitSignals,
): string | null {
  const firsts = firstVisitServices(services);
  const [first] = firsts;
  if (!first || firsts.length === services.length || signals.booked) return null;
  const isFirst = firsts.some((service) => service.id === requestedId);
  const saidFirst = signals.patient.some(saysFirst);
  const saidReturn = signals.patient.some(saysReturn) && !saidFirst;
  if (isFirst) return saidReturn ? returning(first.name) : null;
  // H-123: only a return releases another service; a first visit, or no answer after the
  // question, goes to the first-visit service.
  if (saidReturn) return null;
  if (saidFirst || signals.assistant.some((text) => ASKED.test(text)))
    return firstVisit(first.name);
  return askFirst(first.name);
}

function firstVisitServices(services: readonly NamedService[]): NamedService[] {
  const firsts = services.filter(
    ({ name }) => FIRST_VISIT_SERVICE.test(name) && !NOT_FIRST_SERVICE.test(name),
  );
  const tight = (service: NamedService) => (TIGHT_FIRST_SERVICE.test(service.name) ? 0 : 1);
  return firsts.sort((a, b) => tight(a) - tight(b));
}
