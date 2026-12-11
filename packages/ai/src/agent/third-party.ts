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
const KIN_ARTICLES = new Set(['a', 'o']);

/** The word after a kin word ("mãe Ana"), skipping one article ("mãe a Ana", live run 10/12). */
const namesAfterKin = (words: readonly string[]): string[] =>
  words.flatMap((word, index): string[] => {
    if (!KIN.has(words[index - 1] ?? '')) return [];
    const next = words[index + 1];
    return KIN_ARTICLES.has(word) && next ? [next] : [word];
  });

function patientNames(patientText: string): string[] {
  const words = lower(patientText).match(WORD) ?? [];
  const afterKin = namesAfterKin(words);
  const asked = [...patientText.matchAll(ASKED_ABOUT)].map(({ 1: name = '' }) => lower(name));
  return [...afterKin, ...asked].filter((name) => name.length >= MIN_NAME && !NOT_NAMES.has(name));
}

// H-150: the writer ("eu sou Carlos") is no third party; whoever the writer named to book for
// ("minha mãe Ana", "pra Ana") is none either once a booking ran in this turn or when the
// writer asked to book for that person (H-184).
const SELF_NAME =
  /(?<!\p{L})(?:eu sou|sou|me chamo|meu nome é|aqui é)\s+(?:[oa]\s+)?(\p{L}{3,})/giu;
const BOOKED_FOR = /(?<!\p{L})p(?:a)?ra\s+(?:[oa]\s+)?(\p{L}{3,})/giu;
// H-184: "quero marcar ... para minha mãe Ana" asks to book for someone: offering her times
// reveals nothing, so the name counts as given even before `agendar` runs.
const BOOK_FOR =
  /(?<!\p{L})(?:marc|agend)(?:ar|a|o|ação|amento)(?!\p{L})[^.!?]*(?<!\p{L})p(?:a)?ra\s/iu;
const captured = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(({ 1: name = '' }) => name);

function writerNames(patientText: string, booked: boolean): string[] {
  const words = lower(patientText).match(WORD) ?? [];
  const kin = namesAfterKin(words);
  const forWhom =
    booked || BOOK_FOR.test(patientText) ? [...kin, ...captured(patientText, BOOKED_FOR)] : [];
  return [...captured(patientText, SELF_NAME), ...forWhom];
}

const named = (sentence: string, name: string): boolean =>
  new RegExp(
    ARTICLE + name.replace(REGEX_SPECIAL, String.raw`\$&`) + String.raw`(?!\p{L})`,
    'iu',
  ).test(sentence);

/** `known`: the team, the services and what the tools named; those names are no third party.
 * `booked`: agendar or remarcar ran without error in this turn (H-150). */
export function mentionsThirdParty(
  text: string,
  {
    known = [],
    patientText = '',
    booked = false,
  }: { known?: readonly string[]; patientText?: string; booked?: boolean } = {},
): boolean {
  if (PRONOUN.test(text)) return true;
  const said = lower([...known, ...writerNames(patientText, booked)].join('\n'));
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
