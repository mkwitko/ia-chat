import {
  looksLikePatientData,
  MATERIAL_MAX_FILE_BYTES,
  MATERIAL_MAX_SOURCE_CHARS,
  MATERIAL_MIN_CHARS,
  normalizeMaterial,
} from '@app/core';
import { KnowledgeDocumentKind } from '@app/db';
import { extractText, getDocumentProxy } from 'unpdf';
import { docxText } from './docx.ts';

// H-78: the text of what the professional sent, checked before anything is stored. The file
// itself is never kept: there is no storage for it, and the text is all the assistant needs.

export const MaterialError = {
  tooBig: 'material_too_big',
  unsupported: 'material_unsupported',
  noText: 'material_no_text',
  tooLong: 'material_too_long',
  patientData: 'material_patient_data',
} as const;
export type MaterialError = (typeof MaterialError)[keyof typeof MaterialError];

export type Extracted =
  | { ok: true; kind: KnowledgeDocumentKind; text: string; sizeBytes: number }
  | { ok: false; error: MaterialError };

const PDF_MAGIC = '%PDF-';
const ZIP_MAGIC = 'PK';
const EXTENSION = /\.([a-z0-9]+)$/i;
const TEXT_EXTENSIONS = new Set(['txt', 'md', 'markdown']);
const PDF_EXTENSION = 'pdf';
const DOCX_EXTENSION = 'docx';
const UTF8 = 'utf8';
const REPLACEMENT = '�';
const PLAIN = 'plain';

type FileKind = typeof KnowledgeDocumentKind.pdf | typeof KnowledgeDocumentKind.docx | typeof PLAIN;

/** By extension, confirmed by the first bytes, so a renamed file is refused. */
function fileKind(name: string, bytes: Buffer): FileKind | undefined {
  const extension = EXTENSION.exec(name)?.[1]?.toLowerCase() ?? '';
  const head = bytes.toString('latin1', 0, PDF_MAGIC.length);
  if (extension === PDF_EXTENSION && head === PDF_MAGIC) return KnowledgeDocumentKind.pdf;
  if (extension === DOCX_EXTENSION && head.startsWith(ZIP_MAGIC)) return KnowledgeDocumentKind.docx;
  if (TEXT_EXTENSIONS.has(extension)) return PLAIN;
  return undefined;
}

async function pdfText(bytes: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

async function rawText(kind: FileKind, bytes: Buffer): Promise<string> {
  if (kind === KnowledgeDocumentKind.pdf) return pdfText(bytes);
  if (kind === KnowledgeDocumentKind.docx) return docxText(bytes);
  const text = bytes.toString(UTF8);
  // A binary file renamed to .txt decodes to replacement characters.
  if (text.includes(REPLACEMENT)) throw new Error(MaterialError.unsupported);
  return text;
}

/** The size, emptiness and patient-data checks every source goes through, files or not. */
export function checkedText(
  text: string,
  meta: { kind: KnowledgeDocumentKind; sizeBytes: number },
): Extracted {
  const clean = normalizeMaterial(text);
  if (clean.length < MATERIAL_MIN_CHARS) return { ok: false, error: MaterialError.noText };
  if (clean.length > MATERIAL_MAX_SOURCE_CHARS) return { ok: false, error: MaterialError.tooLong };
  if (looksLikePatientData(clean)) return { ok: false, error: MaterialError.patientData };
  return { ok: true, text: clean, ...meta };
}

export async function extractFile(name: string, bytes: Buffer): Promise<Extracted> {
  if (bytes.length > MATERIAL_MAX_FILE_BYTES) return { ok: false, error: MaterialError.tooBig };
  const kind = fileKind(name, bytes);
  if (!kind) return { ok: false, error: MaterialError.unsupported };
  let text: string;
  try {
    text = await rawText(kind, bytes);
  } catch {
    // A broken or encrypted file: the professional can paste the text instead.
    return { ok: false, error: MaterialError.unsupported };
  }
  const stored = kind === PLAIN ? KnowledgeDocumentKind.text : kind;
  return checkedText(text, { kind: stored, sizeBytes: bytes.length });
}
