import * as z from 'zod';
import { isValidDocument, normalizeDocument } from '../trial/document.ts';
import { Feature } from '../features.ts';

// H-53: images the patient sends, read by a vision model through our gateway. The reading is a
// suggestion for the professional, never an action. H-309 (owner, 01/01/2027): the KIND of every
// image and PDF is also read, so the assistant answers what was sent; the contents stay out of it.

export const ReadingKind = {
  /** RG, CNH or health-plan card: name, CPF and birth date for the client record. */
  idDocument: 'id_document',
  /** Medical request, exam or report: a short factual summary for the professional only. */
  medicalRequest: 'medical_request',
  /** H-309: proof of a payment; only the value and the date are read, never confirmed. */
  receipt: 'receipt',
  /** Good-morning cards, memes, ads and other forwarded pictures. */
  greeting: 'greeting',
  /** H-311: fundraiser, raffle or invitation: someone wants something from the professional. */
  appeal: 'appeal',
  body: 'body',
  place: 'place',
  other: 'other',
} as const;
export type ReadingKind = (typeof ReadingKind)[keyof typeof ReadingKind];

const KIND_BY_FEATURE: Partial<Record<Feature, ReadingKind>> = {
  [Feature.ocrIdCard]: ReadingKind.idDocument,
  [Feature.ocrMedicalRequest]: ReadingKind.medicalRequest,
};

/** The kinds worth asking the model about, from the tenant's enabled features. */
export function readingKindsFor(enabled: readonly Feature[]): ReadingKind[] {
  return enabled.flatMap((feature) => {
    const kind = KIND_BY_FEATURE[feature];
    return kind ? [kind] : [];
  });
}

/** What the model returns; every field nullable, the code decides what is kept. */
export const rawReadingSchema = z.object({
  kind: z.enum(ReadingKind),
  fullName: z.string().nullable().describe('nome completo da pessoa do documento'),
  cpf: z.string().nullable().describe('CPF da pessoa do documento'),
  birthDate: z.string().nullable().describe('data de nascimento, AAAA-MM-DD'),
  summary: z.string().nullable().describe('resumo factual do pedido médico ou exame'),
  amount: z.number().nullable().describe('valor pago do comprovante, em reais'),
  paidOn: z.string().nullable().describe('data do pagamento, AAAA-MM-DD'),
});
export type RawReading = z.infer<typeof rawReadingSchema>;

/** H-309: what the assistant may know of a file. It lives in `messages.media` and goes with it. */
export const fileSeenSchema = z.object({
  kind: z.enum(ReadingKind),
  receipt: z
    .object({ amountCents: z.number().int().positive(), paidOn: z.string().nullable() })
    .optional(),
});
export type FileSeen = z.infer<typeof fileSeenSchema>;

const CENTS = 100;
const MAX_AMOUNT = 100_000;

export function fileSeen({ kind, amount, paidOn }: RawReading): FileSeen {
  const readable = kind === ReadingKind.receipt && amount && amount > 0 && amount < MAX_AMOUNT;
  if (!readable) return { kind };
  return { kind, receipt: { amountCents: Math.round(amount * CENTS), paidOn: pastDate(paidOn) } };
}

export interface IdReading {
  kind: typeof ReadingKind.idDocument;
  fullName: string | null;
  /** Digits only, check digits valid. */
  cpf: string | null;
  birthDate: string | null;
}

/** Health data (LGPD art. 11): shown only to the professional, never to a prompt or a log. */
export interface MedicalReading {
  kind: typeof ReadingKind.medicalRequest;
  summary: string;
}

export type Reading = IdReading | MedicalReading;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 120;
const MAX_SUMMARY = 400;

const validDate = (text: string | null) =>
  text && ISO_DATE.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? text : null;
function short(text: string | null): string | null {
  const kept = text?.trim().slice(0, MAX_TEXT);
  return kept?.length ? kept : null;
}

const CPF_DIGITS = 11;

function validCpf(text: string | null): string | null {
  const digits = normalizeDocument(text ?? '');
  return digits.length === CPF_DIGITS && isValidDocument(digits) ? digits : null;
}

function pastDate(text: string | null): string | null {
  const date = validDate(text);
  return date && Date.parse(date) < Date.now() ? date : null;
}

function idReading(raw: RawReading): IdReading | null {
  const reading = {
    kind: ReadingKind.idDocument,
    fullName: short(raw.fullName),
    cpf: validCpf(raw.cpf),
    birthDate: pastDate(raw.birthDate),
  };
  return reading.fullName || reading.cpf || reading.birthDate ? reading : null;
}

/** The reading the code trusts enough to show, or null (kind off, "other", nonsense values). */
export function cleanReading(raw: RawReading, kinds: readonly ReadingKind[]): Reading | null {
  if (!kinds.includes(raw.kind)) return null;
  switch (raw.kind) {
    case ReadingKind.idDocument:
      return idReading(raw);
    case ReadingKind.medicalRequest: {
      const summary = raw.summary?.trim().slice(0, MAX_SUMMARY);
      return summary ? { kind: raw.kind, summary } : null;
    }
    case ReadingKind.receipt:
    case ReadingKind.greeting:
    case ReadingKind.appeal:
    case ReadingKind.body:
    case ReadingKind.place:
    case ReadingKind.other:
      return null;
    default: {
      const never: never = raw.kind;
      return never;
    }
  }
}
