import { ApiError } from '@/lib/api';
import type { Billing } from '../billing/billing-api';
import { ActivateCopy as Copy } from './clinic-copy';

// "Ligar o assistente" (owner, 03/12/2026): it charges the first month, so the card says what it
// costs, what still stops it, and turns every refusal of the server into words. Pure, so tested.

const ActivateError = {
  whatsappNotConnected: 'whatsapp_not_connected',
  hoursRequired: 'hours_required',
  servicesRequired: 'services_required',
  serviceWithoutProfessional: 'service_without_professional',
  planRequired: 'plan_required',
  setupFeeUnpaid: 'setup_fee_unpaid',
  documentRequired: 'document_required',
  billingOff: 'billing_off',
  billingFailed: 'billing_failed',
} as const;

const BY_CODE: Record<string, string> = {
  [ActivateError.whatsappNotConnected]: Copy.needsWhatsapp,
  [ActivateError.hoursRequired]: Copy.needsHours,
  [ActivateError.servicesRequired]: Copy.needsService,
  [ActivateError.serviceWithoutProfessional]: Copy.needsPerformer,
  [ActivateError.planRequired]: Copy.needsPlan,
  [ActivateError.setupFeeUnpaid]: Copy.feeOpen,
  [ActivateError.documentRequired]: Copy.needsDocument,
  [ActivateError.billingOff]: Copy.billingOff,
  [ActivateError.billingFailed]: Copy.billingFailed,
};
const FORBIDDEN = 403;

/** The message for a refused activation, or null when it is not one of ours (generic error). */
export function activateErrorMessage(error: Error): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === FORBIDDEN) return Copy.forbidden;
  return (error.code && BY_CODE[error.code]) ?? null;
}

type BillingFacts = Pick<
  Billing,
  'enabled' | 'subscribed' | 'complimentary' | 'setupFeeDue' | 'setupFeeOpen' | 'awaitingActivation'
> &
  Pick<Billing, 'firstMonthCents' | 'referralPercent'> &
  Pick<Billing, 'trialAvailable' | 'trialDays' | 'trialConversations' | 'documentSet'>;

/** Read before the refetch: the billing the button was tapped with. */
export const activatedText = (billing: Pick<Billing, 'trialAvailable'> | undefined): string =>
  billing?.trialAvailable ? Copy.trialDone : Copy.done;

/** What the card says, and whether the button works, given the setup and the billing. */
export function activateState(
  ready: boolean,
  billing: BillingFacts | undefined,
): { text: string; canTurnOn: boolean } {
  if (!ready) return { text: Copy.notReady, canTurnOn: false };
  if (!billing?.enabled || billing.subscribed || billing.complimentary)
    return { text: Copy.ready, canTurnOn: true };
  if (billing.trialAvailable)
    return billing.documentSet
      ? { text: Copy.trial(billing.trialDays, billing.trialConversations), canTurnOn: true }
      : { text: Copy.needsDocument, canTurnOn: false };
  if (billing.setupFeeOpen) return { text: Copy.feeOpen, canTurnOn: false };
  if (billing.setupFeeDue && !billing.awaitingActivation)
    return { text: Copy.needsPlan, canTurnOn: false };
  const text = Copy.firstMonth(billing.firstMonthCents, billing.referralPercent);
  return { text, canTurnOn: true };
}
