import { ChargeState, PaymentAccountState } from './types.ts';

const PAYMENT_PREFIX = 'PAYMENT_';
const ACCOUNT_PREFIX = 'ACCOUNT_STATUS_';
const GENERAL_APPROVED = 'ACCOUNT_STATUS_GENERAL_APPROVAL_APPROVED';
const REJECTED = '_REJECTED';
const AWAITING = '_AWAITING_APPROVAL';
const PENDING = '_PENDING';

/** Events subscribed on the sub-account webhook (one per consultório). */
export const PATIENT_WEBHOOK_EVENTS = [
  'PAYMENT_CREATED',
  'PAYMENT_UPDATED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_OVERDUE',
  'PAYMENT_DELETED',
  'ACCOUNT_STATUS_GENERAL_APPROVAL_APPROVED',
  'ACCOUNT_STATUS_GENERAL_APPROVAL_REJECTED',
  'ACCOUNT_STATUS_GENERAL_APPROVAL_AWAITING_APPROVAL',
  'ACCOUNT_STATUS_GENERAL_APPROVAL_PENDING',
  'ACCOUNT_STATUS_DOCUMENT_AWAITING_APPROVAL',
  'ACCOUNT_STATUS_DOCUMENT_REJECTED',
  'ACCOUNT_STATUS_DOCUMENT_PENDING',
  'ACCOUNT_STATUS_COMMERCIAL_INFO_AWAITING_APPROVAL',
  'ACCOUNT_STATUS_COMMERCIAL_INFO_REJECTED',
  'ACCOUNT_STATUS_BANK_ACCOUNT_INFO_REJECTED',
] as const;

const PaymentEvent = {
  received: 'PAYMENT_RECEIVED',
  confirmed: 'PAYMENT_CONFIRMED',
  overdue: 'PAYMENT_OVERDUE',
  deleted: 'PAYMENT_DELETED',
} as const;
const PAID_EVENTS: ReadonlySet<string> = new Set([PaymentEvent.received, PaymentEvent.confirmed]);

/** The charge state an event sets, or null when it changes nothing we show. */
export function chargeStateOf(event: string): ChargeState | null {
  if (PAID_EVENTS.has(event)) return ChargeState.paid;
  if (event === PaymentEvent.overdue) return ChargeState.overdue;
  return event === PaymentEvent.deleted ? ChargeState.cancelled : null;
}

/** The account state an `ACCOUNT_STATUS_*` event sets (only the general approval says "approved"). */
export function accountStateOf(event: string): PaymentAccountState | null {
  if (!event.startsWith(ACCOUNT_PREFIX)) return null;
  if (event === GENERAL_APPROVED) return PaymentAccountState.approved;
  if (event.endsWith(REJECTED)) return PaymentAccountState.rejected;
  if (event.endsWith(AWAITING)) return PaymentAccountState.inReview;
  return event.endsWith(PENDING) ? PaymentAccountState.awaitingDocuments : null;
}

export const isPaymentEvent = (event: string) => event.startsWith(PAYMENT_PREFIX);
