import { MessageType } from '@app/db';
import {
  mentionsUrgency,
  normalize,
  urgencyClass as classOf,
  type UrgencyClass,
} from './urgency.ts';

export { HEALTH_URGENCY_TERMS, onlyHypothetical, UrgencyClass } from './urgency.ts';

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
const END_PUNCTUATION = '.!?';

export function prefilter(
  messages: readonly PrefilterMessage[],
  urgencyTerms: readonly string[],
): { kind: PrefilterKind } {
  const texts = messages.map((message) => normalize(message.text ?? ''));
  if (mentionsUrgency(texts, urgencyTerms)) return { kind: PrefilterKind.urgency };
  if (texts.some(isOptOut)) return { kind: PrefilterKind.optOut };
  if (texts.some(isOptIn)) return { kind: PrefilterKind.optIn };
  if (messages.every((message) => SILENT.has(message.type))) return { kind: PrefilterKind.ignore };
  if (texts.some(Boolean)) return { kind: PrefilterKind.model };
  return { kind: mediaKind(messages) };
}

/** No text anywhere: say what happened to the media, or that the professional will look. */
function mediaKind(messages: readonly PrefilterMessage[]): PrefilterKind {
  if (messages.some((m) => m.mediaUnavailable === true || m.type === MessageType.audio))
    return PrefilterKind.mediaUnavailable;
  if (messages.some((m) => OPAQUE.has(m.type))) return PrefilterKind.media;
  return PrefilterKind.unsupported;
}

/** H-123: physical, emotional or undetermined; only emotional distress gets the CVV. */
export const urgencyClass = (messages: readonly PrefilterMessage[]): UrgencyClass =>
  classOf(messages.map((message) => message.text ?? ''));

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

function trimEndPunctuation(value: string): string {
  let end = value.length;
  while (end > 0 && END_PUNCTUATION.includes(value.charAt(end - 1))) end -= 1;
  return value.slice(0, end);
}
