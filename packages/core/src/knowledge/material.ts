// H-78: the professional's own material (documents and pasted text) in the knowledge base.
// Limits, chunking and the cheap patient-data check live here so the API and the agent agree.

export const MATERIAL_MAX_FILE_BYTES = 5_242_880; // 5 MB
/** About 30 pages of text: a source longer than this is mostly not for patients. */
export const MATERIAL_MAX_SOURCE_CHARS = 60_000;
export const MATERIAL_MAX_TOTAL_CHARS = 300_000;
export const MATERIAL_MAX_SOURCES = 20;
export const MATERIAL_MAX_NAME = 120;
/** Less than this after extraction: a scanned PDF (image only) or an empty file. */
export const MATERIAL_MIN_CHARS = 40;
export const MATERIAL_CHUNK_CHARS = 900;

/** What the agent receives per turn: the best chunks, never the whole material. */
export const REFERENCE_TOP_CHUNKS = 4;
export const REFERENCE_MAX_CHARS = 3000;

const PARAGRAPH = /\n\s*\n/;
const SPACES = /[^\S\n]+/g;
const SENTENCE_END = /(?<=[.!?])\s+/;
const PARAGRAPH_JOIN = '\n\n';

/** Whitespace folded, paragraphs kept: what is stored and searched. */
export function normalizeMaterial(text: string): string {
  return text
    .replaceAll('\r', '')
    .replace(SPACES, ' ')
    .split(PARAGRAPH)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .join(PARAGRAPH_JOIN);
}

/** Pieces glued with `join` while they fit in `max`; a piece is never longer than `max`. */
function pack(parts: readonly string[], max: number, join: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const part of parts) {
    if (current && current.length + join.length + part.length > max) {
      out.push(current);
      current = '';
    }
    current = current ? current + join + part : part;
  }
  if (current) out.push(current);
  return out;
}

function hardCut(text: string, max: number): string[] {
  const out: string[] = [];
  for (let start = 0; start < text.length; start += max) out.push(text.slice(start, start + max));
  return out;
}

/** A paragraph longer than a chunk is cut at sentence ends, then hard at the limit. */
function pieces(paragraph: string, max: number): string[] {
  if (paragraph.length <= max) return [paragraph];
  const sentences = paragraph.split(SENTENCE_END).flatMap((sentence) => hardCut(sentence, max));
  return pack(sentences, max, ' ');
}

/** Paragraphs packed into chunks of at most `max` characters, in reading order. */
export function chunkMaterial(text: string, max = MATERIAL_CHUNK_CHARS): string[] {
  const paragraphs = normalizeMaterial(text).split(PARAGRAPH_JOIN).filter(Boolean);
  return pack(
    paragraphs.flatMap((paragraph) => pieces(paragraph, max)),
    max,
    PARAGRAPH_JOIN,
  );
}

// A formatted CPF, the word CPF before digits, or many phone numbers (a patient list) is the
// shape of patient records. A clinic FAQ has one or two phones and no CPF.
const FORMATTED_CPF = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/;
const LABELLED_CPF = /\bcpf\b\D{0,5}\d{3}/i;
const PHONE = /(?:\(?\d{2}\)?\s?)9\d{4}[-\s]?\d{4}\b/g;
const MAX_PHONES = 5;

/** H-78: true when the text looks like it carries patient records. Cheap and partial on purpose. */
export function looksLikePatientData(text: string): boolean {
  if (FORMATTED_CPF.test(text) || LABELLED_CPF.test(text)) return true;
  const phones = new Set(text.match(PHONE)?.map((phone) => phone.replaceAll(/\D/g, '')));
  return phones.size > MAX_PHONES;
}

const WORD = /[\p{L}\p{N}]{3,}/gu;
const MAX_QUERY_WORDS = 16;
const OR = ' | ';

/**
 * The patient's words as a Postgres `to_tsquery` OR expression. Only letters and digits survive,
 * so nothing typed can change the query syntax. Empty when no word is long enough.
 */
export function searchTerms(text: string): string {
  const words = text.toLocaleLowerCase().match(WORD) ?? [];
  return [...new Set(words)].slice(0, MAX_QUERY_WORDS).join(OR);
}
