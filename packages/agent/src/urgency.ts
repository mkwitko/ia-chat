// Spec 04, pre-filter: the emergency word list and what kind of help the answer gives.
// H-123: conservative. A sign fires unless the same clause clearly denies it ("não estou com
// falta de ar") or it is someone else's past episode that was already attended.

/** Bodily red flags: the emergency answer sends to the SAMU only (lab daily, 08/12/2026). */
const BODILY_URGENCY_TERMS = [
  'dor no peito',
  'aperto no peito',
  'falta de ar',
  'nao consigo respirar',
  'sem ar',
  // Lab daily 08/12/2026 (urgencia-disfarcada): "descendo pro braço e suando frio" reached the model.
  'suor frio',
  'suando frio',
  'desmaiou',
  'desmaio',
  'desmaiei',
  'infarto',
  'avc',
  'derrame',
  'boca torta',
  'perdi a forca',
  'nao consigo mexer',
  'convulsao',
  'convulsionando',
  'sangramento forte',
  'sangrando muito',
];
const EMOTIONAL_URGENCY_TERMS = ['suicid', 'me matar', 'acabar com tudo', 'nao aguento mais viver'];
// H-121: words of distress Jev may flag alone; they keep the CVV in the answer but do not start
// the emergency answer by themselves ("tenho ansiedade, posso fazer?").
const EMOTIONAL_SIGNS = [
  ...EMOTIONAL_URGENCY_TERMS,
  'quero morrer',
  'quero sumir',
  'tirar minha vida',
  'tirar a minha vida',
  'dor na alma',
  'dor emocional',
  'dor da perda',
  'sofrimento emocional',
  'ansiedade',
  'depress',
  'panico',
];
// H-120: pain is a sign of the body; H-123: so are an accident and an injury.
const PHYSICAL =
  /(?<!\p{L})(?:dor|dores|doendo|doi|acidente|ferid[oa]s?|machuc\p{L}*|fratur\p{L}*|quebrei)(?!\p{L})/u;
/** Emergency floor for segments with `sensitivity = health` (spec 11); others bring their own terms. */
export const HEALTH_URGENCY_TERMS = [...BODILY_URGENCY_TERMS, ...EMOTIONAL_URGENCY_TERMS];

/** H-123: which help the emergency answer gives; the CVV only for emotional distress. */
export const UrgencyClass = {
  physical: 'physical',
  emotional: 'emotional',
  undetermined: 'undetermined',
} as const;
export type UrgencyClass = (typeof UrgencyClass)[keyof typeof UrgencyClass];

const DIACRITICS = /\p{Diacritic}/gu;
const SPACES = /\s+/g;
const CLAUSE_BREAK = /[.,;:!?\n]| mas /;
// "não estou com falta de ar", "nem dor no peito", "sem falta de ar": the sign right after.
const NEGATED =
  /(?:(?:^| )nao (?:estou|esta|to|tou|estava|tenho|tive|sinto|senti)(?: mais)?(?: com)?|(?:^| )(?:nem|sem)) $/;
// Someone else's episode in the past, already attended ("minha mãe teve ..., já foi atendida").
const OTHER_PERSON = /(?:^| )(?:minha|meu|ela|ele) /;
const PAST = /(?:^| )(?:teve|tinha|sentiu|ontem|semana passada|mes passado)(?: |$)/;
const ATTENDED = /ja (?:foi|esta sendo) (?:atendid|ao (?:hospital|pronto))|ja passou|ja esta bem/;
const WORDS_BETWEEN = 2;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

export function normalize(value: string): string {
  return value.normalize('NFD').replace(DIACRITICS, '').toLowerCase().replace(SPACES, ' ').trim();
}

/** A sign of `terms` that the text does not clearly deny nor tell as an attended past case. */
export function mentionsUrgency(texts: readonly string[], terms: readonly string[]): boolean {
  const patterns = terms.map(normalize).map(loosePattern);
  return texts.some((text) => {
    const attended = ATTENDED.test(text);
    return text
      .split(CLAUSE_BREAK)
      .some((clause) => patterns.some((pattern) => affirmed(clause, pattern, attended)));
  });
}

function affirmed(clause: string, pattern: RegExp, attended: boolean): boolean {
  const match = new RegExp(pattern.source, 'g');
  const signs = [...clause.matchAll(match)].filter(
    ({ index }) => !NEGATED.test(clause.slice(0, index)),
  );
  if (signs.length === 0) return false;
  return !(attended && OTHER_PERSON.test(clause) && PAST.test(clause));
}

export function urgencyClass(texts: readonly string[]): UrgencyClass {
  const said = texts.map(normalize);
  // No negation here: a denied word of distress still keeps the CVV (conservative).
  const emotional = EMOTIONAL_SIGNS.map(loosePattern);
  if (said.some((text) => emotional.some((pattern) => pattern.test(text))))
    return UrgencyClass.emotional;
  const physical =
    mentionsUrgency(said, BODILY_URGENCY_TERMS) || said.some((text) => PHYSICAL.test(text));
  return physical ? UrgencyClass.physical : UrgencyClass.undetermined;
}

/** "dor no peito" also matches "dor forte no peito": up to two words between the term's words. */
function loosePattern(term: string): RegExp {
  const words = term.split(' ').map((word) => word.replace(REGEX_SPECIAL, String.raw`\$&`));
  return new RegExp(words.join(String.raw`(?: \S+){0,` + String(WORDS_BETWEEN) + '} '));
}
