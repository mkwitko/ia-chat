import { MS_PER_DAY } from '../agenda/zoned.ts';
import type { ReceiptReading } from './reading.ts';

// H-53: does a receipt image look like one of the contact's pending deposits? A suggestion for
// the professional only; the deposit is paid only by their tap (A-17).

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
