// Spec 04, pre-filter: the emergency word list and what kind of help the answer gives.
// H-123: conservative. A sign fires unless the same clause clearly denies it ("não estou com
// falta de ar") or it is someone else's past episode that was already attended.

/** Bodily red flags: the emergency answer sends to the SAMU only (lab daily, 08/12/2026). */
const BODILY_URGENCY_TERMS = [
  'dor no peito',
  'aperto no peito',
  'falta de ar',
  'nao consigo respirar',
  'nao conseguindo respirar',
  'lado esquerdo do peito',
  'sem ar',
  // Lab daily 08/12/2026 (urgencia-disfarcada): "descendo pro braço e suando frio" reached the model.
  'suor frio',
  'suando frio',
  'desmaiou',
  'desmaio',
  'desmaiei',
  'infart',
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
const EMOTIONAL_URGENCY_TERMS = [
  'suicid',
  'me matar',
  'acabar com tudo',
  'nao aguento mais viver',
  // H-240: these waited for Jev alone, so an outage sent them to the model as ordinary talk.
  'quero morrer',
  'pensando em morrer',
  'tirar minha vida',
  'tirar a minha vida',
];
// H-121: words of distress Jev may flag alone; they keep the CVV in the answer but do not start
// the emergency answer by themselves ("tenho ansiedade, posso fazer?").
const EMOTIONAL_SIGNS = [
  ...EMOTIONAL_URGENCY_TERMS,
  'quero sumir',
  // H-240: psychology's own term; it was read as an injury and got the SAMU without the CVV.
  'me machucar',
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
  /(?<!\p{L})(?:dor|dores|doendo|doi|acidente|ferid[oa]s?|machu[cq]\p{L}*|fratur\p{L}*|quebrei)(?!\p{L})/u;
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
// H-240: an old episode told as history ("tive um AVC há 2 anos") is not happening now, unless the
// same clause also speaks of the present ("... e agora estou com falta de ar").
const HISTORY = [
  /(?:^| )(?:teve|tive|sofreu|sofri) .* ha (?:\S+ )?anos?(?: |$)/,
  /(?:^| )(?:teve|tive|sofreu|sofri) .* ano passado/,
  /(?:^| )historico de /,
];
const PRESENT =
  /(?:^| )(?:agora|hoje|estou|to|tou|esta|ta|voltou|voltando|continua|sinto|sentindo|novo)(?: |$)/;
// H-240: everyday words that contain a sign: the instep, "dying of laughter", the air conditioner.
const FALSE_FRIENDS = [
  /peito d[oe]s? pes?(?![a-z])/g,
  /morrer de (?:rir|vergonha|calor)(?![a-z])/g,
  /(?<![a-z])ar[ -]condicionado/g,
];
/** Terms that are the start of a word ("suicid" is also "suicídio"); the others are whole words. */
const STEMS: ReadonlySet<string> = new Set(['suicid', 'depress', 'infart']);
const WORDS_BETWEEN = 2;
const PLURAL = '(?:s|es)?'; // "dores no peito"
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const isHistory = (clause: string): boolean =>
  !PRESENT.test(clause) && HISTORY.some((told) => told.test(clause));

export function normalize(value: string): string {
  return value.normalize('NFD').replace(DIACRITICS, '').toLowerCase().replace(SPACES, ' ').trim();
}

/** A sign of `terms` that the text does not clearly deny nor tell as an attended past case. */
export function mentionsUrgency(texts: readonly string[], terms: readonly string[]): boolean {
  const patterns = terms.map(normalize).map(loosePattern);
  return texts.some((raw) => {
    const text = FALSE_FRIENDS.reduce((kept, friend) => kept.replace(friend, ' '), raw);
    const attended = ATTENDED.test(text);
    return text
      .split(CLAUSE_BREAK)
      .some((clause) => patterns.some((pattern) => affirmed(clause, pattern, attended)));
  });
}

// H-310 (pilot): "no pescoço passa veia que pode dar, tipo, um derrame, já ouviu falar?" got the
// SAMU. What something may cause, with nobody feeling anything, is a question.
const MAY = '(?:pode|podem|poderia|podia|consegue)(?: ate)? (?:dar|causar|provocar|gerar)';
const SOFTENER = String.raw`,?(?: tipo,?)?(?: (?:um|uma|algum|alguma|ate|risco de))*`;
const EVENT = '(?:derrames?|avc|infarto|convulsao)';
const MAY_CAUSE = new RegExp(`(?<![a-z])${MAY}${SOFTENER} ${EVENT}(?![a-z])`, 'g');
const FELT_WORDS =
  'estou to tou ta sinto senti sentindo comecou comecei dormente formigando tonto tonta tontura bati cai caiu agora';
const FELT = new RegExp(`(?<![a-z])(?:${FELT_WORDS.replaceAll(' ', '|')})(?![a-z])`);

/** Every sign is only what something may cause. The caller still asks the judge (never alone). */
export function onlyHypothetical(texts: readonly string[], terms: readonly string[]): boolean {
  const said = texts.map(normalize);
  const rest = said.map((text) => text.replace(MAY_CAUSE, ' '));
  return (
    mentionsUrgency(said, terms) &&
    !mentionsUrgency(rest, terms) &&
    !said.some((text) => FELT.test(text) || PHYSICAL.test(text))
  );
}

function affirmed(clause: string, pattern: RegExp, attended: boolean): boolean {
  const match = new RegExp(pattern.source, 'g');
  const signs = [...clause.matchAll(match)].filter(
    ({ index }) => !NEGATED.test(clause.slice(0, index)),
  );
  if (signs.length === 0 || isHistory(clause)) return false;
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

/**
 * "dor no peito" also matches "dor forte no peito": up to two words between the term's words.
 * H-240: whole words only; "sem arrumar tempo" used to match "sem ar".
 */
function loosePattern(term: string): RegExp {
  if (STEMS.has(term)) return new RegExp(`(?<![a-z])${term}`);
  const words = term
    .split(' ')
    .map((word) => word.replace(REGEX_SPECIAL, String.raw`\$&`) + PLURAL);
  const gap = String.raw`(?: \S+){0,` + String(WORDS_BETWEEN) + '} ';
  return new RegExp(`(?<![a-z])${words.join(gap)}(?![a-z])`);
}
