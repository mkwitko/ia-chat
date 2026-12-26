import { Route } from '@/routes';
import { useBilling, type Billing } from '../billing/billing-api';
import { BillingCopy as Copy } from '../billing/billing-copy';
import type { StatusInputs } from './status-model';

const Status = { setup: 'setup', trial: 'trial', restricted: 'restricted' } as const;
const CHOOSE = { label: Copy.choosePlanAction, to: Route.billing };

/** H-266: the free days, and what happens after them, until a plan is chosen. */
function trialStatus(billing: Billing): StatusInputs['payment'] {
  if (billing.subscribed || billing.trialEndsAt === null) return null;
  if (billing.status === Status.trial)
    return {
      title: Copy.trialUntil(billing.trialEndsAt),
      body: Copy.trialBody(billing.trialEndsAt),
      action: CHOOSE,
    };
  if (billing.status !== Status.restricted) return null;
  return { title: Copy.trialOver, body: Copy.trialOverBody, action: CHOOSE };
}

/**
 * H-266: the 7 free days first, with nothing to choose. Whoever chose a plan before turning the
 * assistant on (owner, 03/12/2026) pays the setup fee, then the first month on activation, and
 * until that payment is confirmed the assistant does not answer.
 */
export function usePaymentStatus(): StatusInputs['payment'] {
  const billing = useBilling().data;
  if (!billing?.enabled || billing.trialAvailable) return null;
  if (billing.status !== Status.setup) return trialStatus(billing);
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
    action: CHOOSE,
  };
}
