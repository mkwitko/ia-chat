import { Route } from '@/routes';
import { useBilling } from '../billing/billing-api';
import { BillingCopy as Copy } from '../billing/billing-copy';
import type { StatusInputs } from './status-model';

const SETUP = 'setup';

/**
 * No free trial (owner decision, 30/11/2026): until the first payment (setup fee + first month)
 * is confirmed the assistant does not answer. Início says so once the guided setup is done.
 */
export function usePaymentStatus(): StatusInputs['payment'] {
  const billing = useBilling().data;
  if (billing?.status !== SETUP || !billing.enabled) return null;
  const open = billing.firstChargeOpen;
  return {
    title: Copy.awaitingTitle,
    body: open ? Copy.awaitingOpen : Copy.awaitingChoose(billing.setupFeeInstallmentCents),
    action: { label: open ? Copy.payInvoice : Copy.choosePlanAction, to: Route.billing },
  };
}
