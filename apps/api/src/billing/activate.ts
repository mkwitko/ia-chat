import { OnboardingStep, PlanId, StepStatus, type BillingProvider } from '@app/core';
import { SetupFee } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ErrorCode } from '../http.ts';
import { completeStep } from '../onboarding/progress.ts';
import { activationBlocked } from '../onboarding/requirements.ts';
import { tenantOf } from '../setup/guarded.ts';
import {
  complimentary,
  failContract,
  prepareContract,
  readTenant,
  type TenantRow,
} from './contract.ts';
import { providerFailed } from './failures.ts';
import { startFirstMonth } from './first-month.ts';

/**
 * What stops the first month: no plan chosen (so no fee charged yet; a waived fee chooses its plan
 * in Assinatura, which starts the month there), or the fee's first installment still unpaid.
 */
function feeBlocked(row: TenantRow): ErrorCode | null {
  if (row.setupFeePaymentId === null) return ErrorCode.planRequired;
  return row.setupFee === SetupFee.due ? ErrorCode.setupFeeUnpaid : null;
}

/**
 * "Ligar o assistente" (moment 2, owner, 03/12/2026): WhatsApp, hours and the setup fee settled;
 * then the first month is charged with the subscription, and only then the step is marked. The
 * assistant stays off until the webhook confirms that payment. Already subscribed: just the step.
 */
export async function activate(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const tenant = tenantOf(request);
  const blocked = await tenant.withTenant((tx) => activationBlocked(tx, tenant.tenantId));
  if (blocked) return failContract(reply, blocked);
  const row = await readTenant(tenant);
  if (!row.billingSubscriptionId && !complimentary(row)) {
    const missing = feeBlocked(row);
    if (missing) return failContract(reply, missing);
    const prepared = await prepareContract(request, { tenant, row, plan: PlanId[row.plan] });
    if ('error' in prepared) return failContract(reply, prepared.error);
    try {
      await startFirstMonth(provider, { tenant, row, input: prepared.contract });
    } catch (error) {
      return providerFailed(request, reply, error);
    }
  }
  const step = { tenantId: tenant.tenantId, step: OnboardingStep.activation };
  await tenant.withTenant((tx) => completeStep(tx, { ...step, status: StepStatus.done }));
  return { ok: true };
}
