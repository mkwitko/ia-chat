import { useNavigate } from 'react-router';
import { AlertCopy } from '@/copy';
import { Route } from '@/routes';
import { useBilling } from '../billing/billing-api';
import type { ServiceAlert } from './alert-bar';
import { planEndBannerDate } from './plan-end-model';

/**
 * H-183: a courtesy plan ends soon, and the assistant stops answering clients at the end date.
 * Shown from 7 days before, with the way to talk to us (the Ajuda screen).
 */
export function usePlanEndAlert(): ServiceAlert | null {
  const billing = useBilling().data;
  const navigate = useNavigate();
  const date = billing?.complimentary ? planEndBannerDate(billing.planEndsAt, new Date()) : null;
  if (!date) return null;
  return {
    message: AlertCopy.planEnds(date),
    action: AlertCopy.contactUs,
    onAction: () => void navigate(Route.support),
  };
}
