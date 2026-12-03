import { notifyError } from '@/lib/notify';
import { ApiError } from '@/lib/api';
import { BillingCopy as Copy } from './billing-copy';

const FORBIDDEN = 403;
const CONFLICT = 409;

export function onBillingError(error: Error) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === CONFLICT) notifyError(Copy.documentTaken);
  else notifyError(status === FORBIDDEN ? Copy.forbidden : Copy.failed);
}
