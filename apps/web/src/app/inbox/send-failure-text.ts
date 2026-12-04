import { ApiError } from '@/lib/api';
import { labelOf } from '@/i18n/messages';
import { SendFailureCopy } from './inbox-copy';

/** The specific, actionable message for a refused send; `fallback` when the reason is unknown. */
export function sendFailureText(error: unknown, fallback: string): string {
  const reason = error instanceof ApiError ? error.reason : undefined;
  return labelOf(SendFailureCopy, reason ?? '') ?? fallback;
}
