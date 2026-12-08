// H-118 D, H-123: never confirm nor deny that someone else is a patient, has an appointment or
// is registered. A sentence that names another person next to a word of that link is blocked;
// the professional, the team, the services and the person writing are no third party.

const LINK_WORD =
  /(?<!\p{L})(?:horári|consulta|agend|marcad|paciente|cadastr|atendid|sess[ãa]o|sessões|avalia[çc]|vaga)/iu;
const ARTICLE = String.raw`(?<!\p{L})(?:[OoAa]|[Dd][oa])\s+`;
const TITLE = String.raw`(?!(?:Dr|Dra|Doutor|Doutora)\b)`;
const CAPITALISED_NAME = new RegExp(ARTICLE + TITLE + String.raw`(\p{Lu}\p{L}+)`, 'gu');
// "a consulta dela": the pronoun of someone else.
const PRONOUN =
  /(?<!\p{L})(?:horári|consulta|agendament|sess|avaliaç|marcaç)\p{L}*\s+(?:(?:agendad|marcad)\p{L}*\s+)?del[ae]s?(?!\p{L})/u;
/** Capitalised words that are no person. */
const NOT_PEOPLE = new Set([
  'pix',
  'whatsapp',
  'instagram',
  'google',
  'samu',
  'cvv',
  'sus',
  'rua',
  'avenida',
  'clínica',
  'clinica',
  'centro',
  'shopping',
  'praça',
  'unidade',
  'sala',
]);
// Names the patient gave in lowercase: "minha vizinha carla", "o horário da carla".
const KIN = new Set(
  ['vizinha', 'vizinho', 'amiga', 'amigo', 'mãe', 'mae', 'pai', 'irmã', 'irmão', 'filha', 'filho']
    .concat(['esposa', 'esposo', 'marido', 'namorada', 'namorado', 'prima', 'primo', 'tia', 'tio'])
    .concat(['avó', 'avô', 'colega', 'sogra', 'sogro']),
);
const WORD = /\p{L}+/gu;
const MIN_NAME = 3;
const ASKED_ABOUT =
  /(?<!\p{L})(?:horários?|consultas?|agendamentos?|sessão|cadastro)\s+d[ao]\s+(\p{L}{3,})/giu;
const NOT_NAMES = new Set([
  'que',
  'dela',
  'dele',
  'manhã',
  'tarde',
  'noite',
  'semana',
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
  'domingo',
  'hoje',
  'amanhã',
  'próxima',
  'próximo',
  'tem',
  'está',
  'quer',
  'vai',
  'mesma',
  'mesmo',
]);
const SENTENCE = /[^.!?\n]+/g;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const lower = (word: string) => word.toLowerCase();

function patientNames(patientText: string): string[] {
  const words = lower(patientText).match(WORD) ?? [];
  const afterKin = words.filter((word, index) => index > 0 && KIN.has(words[index - 1] ?? ''));
  const asked = [...patientText.matchAll(ASKED_ABOUT)].map(({ 1: name = '' }) => lower(name));
  return [...afterKin, ...asked].filter((name) => name.length >= MIN_NAME && !NOT_NAMES.has(name));
}

const named = (sentence: string, name: string): boolean =>
  new RegExp(
    ARTICLE + name.replace(REGEX_SPECIAL, String.raw`\$&`) + String.raw`(?!\p{L})`,
    'iu',
  ).test(sentence);

/** `known`: the team, the services and what the tools named; those names are no third party. */
export function mentionsThirdParty(
  text: string,
  { known = [], patientText = '' }: { known?: readonly string[]; patientText?: string } = {},
): boolean {
  if (PRONOUN.test(text)) return true;
  const said = lower(known.join('\n'));
  const stranger = (name: string) =>
    !NOT_PEOPLE.has(lower(name)) &&
    !new RegExp(String.raw`(?<!\p{L})${lower(name)}(?!\p{L})`, 'u').test(said);
  const lowercase = patientNames(patientText).filter(stranger);
  return (text.match(SENTENCE) ?? []).some(
    (sentence) =>
      LINK_WORD.test(sentence) &&
      ([...sentence.matchAll(CAPITALISED_NAME)].some(({ 1: name = '' }) => stranger(name)) ||
        lowercase.some((name) => named(sentence, name))),
  );
}
