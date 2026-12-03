import { Route } from '@/routes';
import { useBilling } from '../billing/billing-api';
import { BillingCopy as Copy } from '../billing/billing-copy';
import type { StatusInputs } from './status-model';

const SETUP = 'setup';

/**
 * No free trial (owner decision, 30/11/2026). Owner, 03/12/2026: the plan is chosen first (setup
 * fee only); turning the assistant on charges the first month, and until that payment is
 * confirmed the assistant does not answer. Início asks for the plan, then for the first month.
 */
export function usePaymentStatus(): StatusInputs['payment'] {
  const billing = useBilling().data;
  if (billing?.status !== SETUP || !billing.enabled) return null;
  if (billing.firstMonthOpen)
    return {
      title: Copy.awaitingTitle,
      body: Copy.awaitingOpen,
      action: { label: Copy.payInvoice, to: Route.billing },
    };
  if (billing.subscribed || billing.awaitingActivation) return null;
  return {
    title: Copy.chooseTitle,
    body: Copy.awaitingChoose(billing.setupFeeInstallmentCents),
    action: { label: Copy.choosePlanAction, to: Route.billing },
  };
}
