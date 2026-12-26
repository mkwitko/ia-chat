import { CloudApiError, QrSendRefusal, QrSendRefused, WahaError } from '@app/channels';

// H-241: a provider hiccup, a network drop or a send cap used to lose the reminder for good.

const MS_PER_MINUTE = 60_000;
/** Wait before each new attempt; past the last one the message fails. */
const RetryWait = { first: 1, second: 5, third: 15, last: 60 } as const;
const RETRY_AFTER_MINUTES = Object.values(RetryWait);
const SERVER_ERROR = 500;
/** Our own input check, before any request went out. */
const NEVER_SENT = 0;

/** Meta error codes that pass with time: rate limits and "try again later". */
const TEMPORARY_CODES: ReadonlySet<string> = new Set([
  '4',
  '80007',
  '130429',
  '131000',
  '131016',
  '131056',
  '133004',
]);

/** When to try again after failure number `attempts` (from 1); null: give up. */
export function nextAttempt(
  error: unknown,
  { attempts, now }: { attempts: number; now: Date },
): Date | null {
  const wait = RETRY_AFTER_MINUTES[attempts - 1];
  if (wait === undefined || isFinal(error)) return null;
  return new Date(now.getTime() + wait * MS_PER_MINUTE);
}

/**
 * A refusal that asking again will not change. Anything unknown is worth another try, a timeout
 * included: it may have been delivered, and a repeated reminder is better than a lost one.
 */
export function isFinal(error: unknown): boolean {
  if (error instanceof CloudApiError)
    return error.status < SERVER_ERROR && !TEMPORARY_CODES.has(error.code ?? '');
  if (error instanceof WahaError) return error.status === NEVER_SENT;
  return error instanceof QrSendRefused && error.refusal === QrSendRefusal.neverWrote;
}
