import { OnboardingStep, PlanId, StepStatus, type BillingProvider } from '@app/core';
import { SetupFee } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode } from '../http.ts';
import { completeStep } from '../onboarding/progress.ts';
import { activationBlocked } from '../onboarding/requirements.ts';
import { tenantOf } from '../setup/guarded.ts';
import {
  complimentary,
  failContract,
  prepareContract,
  readTenant,
  trialAvailable,
  type TenantRow,
} from './contract.ts';
import { providerFailed } from './failures.ts';
import { startFirstMonth } from './first-month.ts';
import { startTrial } from './trial.ts';

/**
 * What stops the first month: no plan chosen (so no fee charged yet; a waived fee chooses its plan
 * in Assinatura, which starts the month there), or the fee's first installment still unpaid.
 */
function feeBlocked(row: TenantRow): ErrorCode | null {
  if (row.setupFeePaymentId === null) return ErrorCode.planRequired;
  return row.setupFee === SetupFee.due ? ErrorCode.setupFeeUnpaid : null;
}

interface Charge {
  provider: BillingProvider;
  tenant: TenantContext;
  row: TenantRow;
}

/** True once charged; otherwise the refusal was already answered. */
async function chargeFirstMonth(
  request: FastifyRequest,
  reply: FastifyReply,
  { provider, tenant, row }: Charge,
): Promise<boolean> {
  const missing = feeBlocked(row);
  const prepared = missing
    ? { error: missing }
    : await prepareContract(request, { tenant, row, plan: PlanId[row.plan] });
  if ('error' in prepared) {
    failContract(reply, prepared.error);
    return false;
  }
  try {
    await startFirstMonth(provider, { tenant, row, input: prepared.contract });
  } catch (error) {
    providerFailed(request, reply, error);
    return false;
  }
  return true;
}

/**
 * "Ligar o assistente". The first time it starts the 7 free days (H-266). With a plan chosen before
 * that (moment 2, owner, 03/12/2026): WhatsApp, hours and the setup fee settled;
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
  if (trialAvailable(row)) {
    // One trial per CPF/CNPJ: the document is unique among the accounts.
    if (!row.document) return failContract(reply, ErrorCode.documentRequired);
    await tenant.withTenant((tx) => startTrial(tx, tenant, new Date()));
    return { ok: true };
  }
  if (!row.billingSubscriptionId && !complimentary(row)) {
    if (!(await chargeFirstMonth(request, reply, { provider, tenant, row }))) return reply;
  }
  const step = { tenantId: tenant.tenantId, step: OnboardingStep.activation };
  await tenant.withTenant((tx) => completeStep(tx, { ...step, status: StepStatus.done }));
  return { ok: true };
}
