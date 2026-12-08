import { MessageType } from '@app/db';

// Spec 04, "Fluxo de um turno", step 1: rules that run before any model call. The word
// lists are the floor; the Jev judgments (E-14) complement them, never replace them.

export const PrefilterKind = {
  urgency: 'urgency',
  optOut: 'opt_out',
  optIn: 'opt_in',
  ignore: 'ignore',
  unsupported: 'unsupported',
  /** Image or document alone (RN-22): never read; the professional looks. */
  media: 'media',
  /** Audio nobody could transcribe, or media that failed to download (RF-24). */
  mediaUnavailable: 'media_unavailable',
  model: 'model',
} as const;
export type PrefilterKind = (typeof PrefilterKind)[keyof typeof PrefilterKind];

export interface PrefilterMessage {
  type: MessageType;
  /** Text, caption or audio transcript. */
  text: string | null;
  /** RF-24: the download failed for good. */
  mediaUnavailable?: boolean;
}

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
// H-120 (lab fora-do-escopo): Jev alone flagged "dor forte na barriga" and the answer cited the
// CVV. Pain is a sign of the body too; the CVV goes only where there is no such sign.
const PAIN = /(?<!\p{L})(?:dor|dores|doendo|doi)(?!\p{L})/u;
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
  'sofrimento emocional',
  'ansiedade',
  'depress',
  'panico',
];
/** Emergency floor for segments with `sensitivity = health` (spec 11); others bring their own terms. */
export const HEALTH_URGENCY_TERMS = [...BODILY_URGENCY_TERMS, ...EMOTIONAL_URGENCY_TERMS];
const STOP_WORDS = new Set(['parar', 'pare', 'sair', 'stop', 'descadastrar', 'cancelar inscricao']);
const OPT_OUT_PHRASES = [
  'nao quero mais receber',
  'pare de me mandar',
  'parem de me mandar',
  'para de me mandar',
  'me tira da lista',
  'nao me mandem mais',
  'nao me mande mais',
  // "para de mandar mensagem" (lab batch 1, 04/12/2026): the model only handed off.
  'para de mandar mensage',
  'pare de mandar mensage',
  'parem de mandar mensage',
];
const OPT_IN_WORDS = new Set(['voltar', 'reativar']);
const OPT_IN_PHRASES = [
  'quero voltar a receber',
  'pode voltar a mandar',
  'volte a me mandar',
  'quero receber de novo',
];
// Registered, never answered on their own (spec 03, table by content type).
const SILENT = new Set<MessageType>([MessageType.sticker, MessageType.location]);
const OPAQUE = new Set<MessageType>([MessageType.image, MessageType.document]);
const DIACRITICS = /\p{Diacritic}/gu;
const SPACES = /\s+/g;
const END_PUNCTUATION = '.!?';

export function prefilter(
  messages: readonly PrefilterMessage[],
  urgencyTerms: readonly string[],
): { kind: PrefilterKind } {
  const texts = messages.map((message) => normalize(message.text ?? ''));
  if (mentions(texts, urgencyTerms)) return { kind: PrefilterKind.urgency };
  if (texts.some(isOptOut)) return { kind: PrefilterKind.optOut };
  if (texts.some(isOptIn)) return { kind: PrefilterKind.optIn };
  if (messages.every((message) => SILENT.has(message.type))) return { kind: PrefilterKind.ignore };
  if (texts.some(Boolean)) return { kind: PrefilterKind.model };
  return { kind: mediaKind(messages) };
}

/**
 * A bodily red flag and no word of emotional distress: the emergency answer leaves the CVV out
 * (lab daily 08/12/2026: chest pain got "se estiver em sofrimento emocional, o CVV..."). Anything
 * else (Jev alone without pain, an area's own terms) keeps both numbers.
 */
export function bodilyUrgency(messages: readonly PrefilterMessage[]): boolean {
  const texts = messages.map((message) => normalize(message.text ?? ''));
  const bodily = mentions(texts, BODILY_URGENCY_TERMS) || texts.some((value) => PAIN.test(value));
  return bodily && !mentions(texts, EMOTIONAL_SIGNS);
}

function mentions(texts: readonly string[], terms: readonly string[]): boolean {
  const patterns = terms.map(normalize).map(loosePattern);
  return texts.some((value) => patterns.some((pattern) => pattern.test(value)));
}

/** No text anywhere: say what happened to the media, or that the professional will look. */
function mediaKind(messages: readonly PrefilterMessage[]): PrefilterKind {
  if (messages.some((m) => m.mediaUnavailable === true || m.type === MessageType.audio))
    return PrefilterKind.mediaUnavailable;
  if (messages.some((m) => OPAQUE.has(m.type))) return PrefilterKind.media;
  return PrefilterKind.unsupported;
}

const WORDS_BETWEEN = 2;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

/** "dor no peito" also matches "dor forte no peito": up to two words between the term's words. */
function loosePattern(term: string): RegExp {
  const words = term.split(' ').map((word) => word.replace(REGEX_SPECIAL, String.raw`\$&`));
  return new RegExp(words.join(String.raw`(?: \S+){0,` + String(WORDS_BETWEEN) + '} '));
}

function isOptOut(value: string): boolean {
  return (
    STOP_WORDS.has(trimEndPunctuation(value)) ||
    OPT_OUT_PHRASES.some((phrase) => value.includes(phrase))
  );
}

function isOptIn(value: string): boolean {
  return (
    OPT_IN_WORDS.has(trimEndPunctuation(value)) ||
    OPT_IN_PHRASES.some((phrase) => value.includes(phrase))
  );
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(DIACRITICS, '').toLowerCase().replace(SPACES, ' ').trim();
}

function trimEndPunctuation(value: string): string {
  let end = value.length;
  while (end > 0 && END_PUNCTUATION.includes(value.charAt(end - 1))) end -= 1;
  return value.slice(0, end);
}
