import { CloudApiError, QrSendRefusal, QrSendRefused, WahaError } from '@app/channels';

/** Why a panel send failed, in codes the panel turns into plain Portuguese. Never message content. */
export const SendFailureReason = {
  recipientNotAllowed: 'recipient_not_allowed',
  outsideWindow: 'outside_window',
  undeliverable: 'undeliverable',
  rateLimited: 'rate_limited',
  authExpired: 'auth_expired',
  disconnected: 'disconnected',
  unknown: 'unknown',
} as const;
export type SendFailureReason = (typeof SendFailureReason)[keyof typeof SendFailureReason];

/** WhatsApp Cloud API error codes (Meta "Error codes" list). */
const CLOUD_REASONS: Record<string, SendFailureReason> = {
  '131030': SendFailureReason.recipientNotAllowed,
  '131047': SendFailureReason.outsideWindow,
  '131026': SendFailureReason.undeliverable,
  '4': SendFailureReason.rateLimited,
  '80007': SendFailureReason.rateLimited,
  '130429': SendFailureReason.rateLimited,
  '131056': SendFailureReason.rateLimited,
  '190': SendFailureReason.authExpired,
};

const QR_REASONS: Record<QrSendRefusal, SendFailureReason> = {
  [QrSendRefusal.neverWrote]: SendFailureReason.outsideWindow,
  [QrSendRefusal.minuteCap]: SendFailureReason.rateLimited,
  [QrSendRefusal.dayCap]: SendFailureReason.rateLimited,
};

/** WAHA answers with a status when the session is down; status 0 is our own input check. */
export function sendFailureReason(error: unknown): SendFailureReason {
  if (error instanceof CloudApiError)
    return CLOUD_REASONS[error.code ?? ''] ?? SendFailureReason.unknown;
  if (error instanceof QrSendRefused) return QR_REASONS[error.refusal];
  if (error instanceof WahaError && error.status > 0) return SendFailureReason.disconnected;
  return SendFailureReason.unknown;
}
