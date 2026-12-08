import { MINUTES_PER_DAY } from '../agenda/zoned.ts';
import { pixCopyPaste } from './brcode.ts';
import { DepositMethod } from './prepayment.ts';

// Spec 05, "Sinal via Pix" (H-52, H-85): every deposit provider sits behind this interface, like
// the WhatsApp channel. Now: the professional's own Pix key with manual confirmation. Next: a
// provider with webhooks (Asaas sub-accounts, pending approval), which plugs in `webhook` and
// reaches the same `confirmDepositByReference` (packages/db) as any other.

export interface DepositRequest {
  amountCents: number;
  /** Our payment id: the reference the payer sees and the webhook brings back. */
  reference: string;
  method: DepositMethod;
  /** When the charge stops being payable; null = no deadline (prepayment not required). */
  expiresAt: Date | null;
}

export interface DepositCharge {
  copyPaste: string;
  /** The provider's own id for the charge, when it has one. */
  providerChargeId?: string;
}

/**
 * What a provider that confirms by itself hands to the confirmation path: its webhook, once the
 * signature is checked, yields one of these, matched to our payment by `reference`.
 */
export interface DepositConfirmation {
  reference: string;
  amountCents: number;
  paidAt: Date;
}

export interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
}

/** The provider's webhook: signature check first, then the confirmation it carries (if any). */
export interface DepositWebhook {
  verify(request: WebhookRequest): boolean;
  /** A payment confirmed, or null for events we ignore (created, refunded...). */
  parse(request: WebhookRequest): DepositConfirmation | null;
}

export interface DepositProvider {
  /** Stored on the payment (`payments.provider`). */
  name: string;
  methods: readonly DepositMethod[];
  /** False: only the professional's tap marks it paid (A-17: a receipt image proves nothing). */
  confirmsAutomatically: boolean;
  createCharge(request: DepositRequest): Promise<DepositCharge>;
  webhook?: DepositWebhook;
}

export interface PixReceiver {
  key: string;
  receiverName: string;
  city: string;
}

export const PIX_MANUAL = 'pix_manual';
const NOT_TXID = /[^A-Za-z0-9]/g;

export function manualPixProvider(receiver: PixReceiver): DepositProvider {
  return {
    name: PIX_MANUAL,
    methods: [DepositMethod.pix],
    confirmsAutomatically: false,
    createCharge: ({ amountCents, reference }) =>
      Promise.resolve({
        copyPaste: pixCopyPaste({
          ...receiver,
          amountCents,
          txid: reference.replace(NOT_TXID, ''),
        }),
      }),
  };
}

/** Spec 05: the slot is held this long by default while the deposit is not confirmed. */
export const DEFAULT_HOLD_MINUTES = 30;
export const MIN_HOLD_MINUTES = 10;
export const MAX_HOLD_MINUTES = MINUTES_PER_DAY;
