// H-118 D, H-123: never confirm nor deny that someone else is a patient, has an appointment or
// is registered. A sentence that names another person next to a word of that link is blocked;
// the professional, the team, the services and the person writing are no third party.

import { KIN, NOT_NAMES, NOT_PEOPLE } from './third-party-words.ts';

const LINK_WORD =
  /(?<!\p{L})(?:horári|consulta|agend|marcad|paciente|cadastr|atendid|sess[ãa]o|sessões|avalia[çc]|vaga)/iu;
const ARTICLE = String.raw`(?<!\p{L})(?:[OoAa]|[Dd][oa])\s+`;
const TITLE = String.raw`(?!(?:Dr|Dra|Doutor|Doutora)\b)`;
const CAPITALISED_NAME = new RegExp(ARTICLE + TITLE + String.raw`(\p{Lu}\p{L}+)`, 'gu');
// "Sim, Carla tem consulta marcada", "A consulta com Carla": a name with no article.
const BARE_NAME = new RegExp(
  String.raw`(?:(?:^|[,;:])\s*|(?<!\p{L})com\s+)` + TITLE + String.raw`(\p{Lu}\p{L}+)`,
  'gu',
);
const BARE_VERB = /^\s+(?:já\s+)?(?:tem|está|ficou|marcou|agendou)(?!\p{L})/u;
// "a consulta dela": the pronoun of someone else.
const PRONOUN =
  /(?<!\p{L})(?:horári|consulta|agendament|sess|avaliaç|marcaç)\p{L}*\s+(?:(?:agendad|marcad)\p{L}*\s+)?del[ae]s?(?!\p{L})/u;
const WORD = /\p{L}+/gu;
const MIN_NAME = 3;
// "o nome dela é Ana", "ela se chama Ana": the writer names the other person.
const NAMED_AS = /(?<!\p{L})(?:nome\s+del[ae]\s+é|se\s+chama)\s+(?:[oa]\s+)?(\p{L}{3,})/giu;
const ASKED_ABOUT =
  /(?<!\p{L})(?:horários?|consultas?|agendamentos?|sessão|cadastro)\s+d[ao]\s+(\p{L}{3,})/giu;
const SENTENCE = /[^.!?\n]+/g;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const lower = (word: string) => word.toLowerCase();
const SKIPPED = new Set(['a', 'o', 'dona', 'seu', 'sr', 'sra', 'senhor', 'senhora']);
const plain = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '');

/** The word after a kin word ("mãe Ana"), skipping articles and honorifics ("mãe a Ana",
 * "mãe dona Ana"). */
const namesAfterKin = (words: readonly string[]): string[] =>
  words.filter((word, index) => {
    if (SKIPPED.has(word)) return false;
    let at = index - 1;
    while (at >= 0 && SKIPPED.has(words[at] ?? '')) at--;
    return at >= 0 && KIN.has(plain(words[at] ?? ''));
  });

const relatives = (patientText: string): string[] => [
  ...namesAfterKin(lower(patientText).match(WORD) ?? []),
  ...[...patientText.matchAll(NAMED_AS)].map(({ 1: name = '' }) => lower(name)),
];

function patientNames(patientText: string): string[] {
  const afterKin = relatives(patientText);
  const asked = [...patientText.matchAll(ASKED_ABOUT)].map(({ 1: name = '' }) => lower(name));
  return [...afterKin, ...asked].filter((name) => name.length >= MIN_NAME && !NOT_NAMES.has(name));
}

// H-150: the writer ("eu sou Carlos") is no third party; whoever the writer named to book for
// ("minha mãe Ana", "pra Ana") is none either once a booking ran in this turn or when the
// writer asked to book for that person (H-184).
const SELF_NAME =
  /(?<!\p{L})(?:eu sou|sou|me chamo|meu nome é|aqui é)\s+(?:[oa]\s+)?(\p{L}{3,})/giu;
const BOOKED_FOR = /(?<!\p{L})p(?:a?ra|ro)s?\s+(?:[oa]\s+)?(\p{L}{3,})/giu;
// H-184: "quero marcar ... para minha mãe Ana" asks to book for someone: offering her times
// reveals nothing, so the name counts as given even before `agendar` runs. Read on the text
// without accents, across lines (one message per line), and for "tem horário pra Ana".
const BOOK_VERB = /(?<!\p{L})(?:(?:marc|agend)(?:ar|a|e|o|acao|amento)|marque)(?!\p{L})/iu;
const BOOK_NOUN =
  /(?<!\p{L})(?:tem|ter|queria|quero|preciso de|uma?)\s+(?:horario|vaga|consulta|avaliacao|sessao)/iu;
const FOR_WORD = /(?<!\p{L})p(?:a?ra|ro)s?\s/iu;
const books = (patientText: string) => {
  const text = plain(patientText);
  return (
    (BOOK_VERB.test(text) || BOOK_NOUN.test(text)) &&
    (FOR_WORD.test(text) || [...patientText.matchAll(NAMED_AS)].length > 0)
  );
};
const captured = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(({ 1: name = '' }) => name);

function writerNames(patientText: string, booked: boolean): string[] {
  const forWhom =
    booked || books(patientText)
      ? [...relatives(patientText), ...captured(patientText, BOOKED_FOR)]
      : [];
  return [...captured(patientText, SELF_NAME), ...forWhom];
}

/** "com Carla" always counts; "Carla tem/está..." only when a verb of the link follows. */
function bareStranger(
  sentence: string,
  found: RegExpMatchArray,
  stranger: (name: string) => boolean,
): boolean {
  const name = found[1] ?? '';
  const after = sentence.slice((found.index ?? 0) + found[0].length);
  return (
    stranger(name) && (/com\s*$/u.test(found[0].slice(0, -name.length)) || BARE_VERB.test(after))
  );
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
  if (PRONOUN.test(text) && !booked && !books(patientText)) return true;
  const said = lower([...known, ...writerNames(patientText, booked)].join('\n'));
  const stranger = (name: string) =>
    !NOT_PEOPLE.has(lower(name)) &&
    !new RegExp(String.raw`(?<!\p{L})${lower(name)}(?!\p{L})`, 'u').test(said);
  const lowercase = patientNames(patientText).filter(stranger);
  return (text.match(SENTENCE) ?? []).some(
    (sentence) =>
      LINK_WORD.test(sentence) &&
      ([...sentence.matchAll(CAPITALISED_NAME)].some(({ 1: name = '' }) => stranger(name)) ||
        [...sentence.matchAll(BARE_NAME)].some((found) =>
          bareStranger(sentence, found, stranger),
        ) ||
        lowercase.some((name) => named(sentence, name))),
  );
}
