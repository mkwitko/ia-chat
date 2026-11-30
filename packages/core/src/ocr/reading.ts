import * as z from 'zod';
import { MS_PER_DAY } from '../agenda/zoned.ts';
import { Feature } from '../features.ts';

// H-53: images the patient sends, read by a vision model through our gateway. The reading is a
// suggestion for the professional, never an action: a receipt image can be forged (A-17).

export const ReadingKind = {
  pixReceipt: 'pix_receipt',
  other: 'other',
} as const;
export type ReadingKind = (typeof ReadingKind)[keyof typeof ReadingKind];

const KIND_BY_FEATURE: Partial<Record<Feature, ReadingKind>> = {
  [Feature.ocrPixReceipt]: ReadingKind.pixReceipt,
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
  amountCents: z.number().nullable().describe('valor pago em centavos, inteiro'),
  date: z.string().nullable().describe('data do pagamento, AAAA-MM-DD'),
  payee: z.string().nullable().describe('nome de quem recebeu'),
  pixKey: z.string().nullable().describe('chave Pix de quem recebeu, como aparece'),
});
export type RawReading = z.infer<typeof rawReadingSchema>;

export interface ReceiptReading {
  kind: typeof ReadingKind.pixReceipt;
  amountCents: number;
  date: string | null;
  payee: string | null;
  pixKey: string | null;
}
export type Reading = ReceiptReading;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 120;

const validDate = (text: string | null) =>
  text && ISO_DATE.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? text : null;
function short(text: string | null): string | null {
  const kept = text?.trim().slice(0, MAX_TEXT);
  return kept?.length ? kept : null;
}

/** The reading the code trusts enough to show, or null (kind off, "other", nonsense values). */
export function cleanReading(raw: RawReading, kinds: readonly ReadingKind[]): Reading | null {
  if (!kinds.includes(raw.kind)) return null;
  switch (raw.kind) {
    case ReadingKind.pixReceipt:
      if (!Number.isInteger(raw.amountCents) || (raw.amountCents ?? 0) <= 0) return null;
      return {
        kind: raw.kind,
        amountCents: raw.amountCents ?? 0,
        date: validDate(raw.date),
        payee: short(raw.payee),
        pixKey: short(raw.pixKey),
      };
    case ReadingKind.other:
      return null;
    default: {
      const never: never = raw.kind;
      return never;
    }
  }
}

export interface PendingDepositRef {
  id: string;
  amountCents: number;
  createdAt: Date;
  expiresAt: Date | null;
}

const MASK = '*';
const AT = '@';
const NOT_DIGIT = /\D/g;
const MIN_KEY_DIGITS = 8;

/** Same key, tolerating formatting and a missing +55; a masked or absent key does not refuse. */
function sameKey(seen: string | null, ours: string): boolean {
  if (!seen || seen.includes(MASK)) return true;
  if (seen.includes(AT) || ours.includes(AT))
    return seen.trim().toLowerCase() === ours.toLowerCase();
  const a = seen.replace(NOT_DIGIT, '');
  const b = ours.replace(NOT_DIGIT, '');
  if (a.length < MIN_KEY_DIGITS || b.length < MIN_KEY_DIGITS)
    return seen.trim().toLowerCase() === ours.toLowerCase();
  return a.endsWith(b) || b.endsWith(a);
}

/** Paid from the day before the booking up to the day after "now" (clock and time zones). */
function plausibleDate(date: string | null, deposit: PendingDepositRef, now: Date): boolean {
  if (!date) return true;
  const day = Date.parse(`${date}T00:00:00Z`);
  return day >= deposit.createdAt.getTime() - MS_PER_DAY && day <= now.getTime() + MS_PER_DAY;
}

/** The pending deposit this receipt looks like (same amount, key, plausible date), or null. */
export function matchReceipt(
  receipt: Pick<ReceiptReading, 'amountCents' | 'date' | 'pixKey'>,
  scope: { deposits: readonly PendingDepositRef[]; pixKey: string; now: Date },
): string | null {
  if (!sameKey(receipt.pixKey, scope.pixKey)) return null;
  const matches = scope.deposits
    .filter((deposit) => deposit.amountCents === receipt.amountCents)
    .filter((deposit) => plausibleDate(receipt.date, deposit, scope.now))
    .toSorted((a, b) => (a.expiresAt?.getTime() ?? 0) - (b.expiresAt?.getTime() ?? 0));
  return matches[0]?.id ?? null;
}
