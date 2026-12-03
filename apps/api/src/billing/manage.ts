import { subscriptionCents, type BillingProvider, type PlanId } from '@app/core';
import { markSubscriptionCancelled, SetupFee } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { awaitingActivation, ENTITY, fitsPlan, planBody, readTenant } from './contract.ts';
import { fail, providerFailed } from './failures.ts';

/** The fee's installments while the first is unpaid: cancelling the contract takes both. */
const openFee = (row: { setupFee: SetupFee; setupFeePaymentId: string | null }) =>
  row.setupFee === SetupFee.due ? row.setupFeePaymentId : null;

async function savePlan(tenant: TenantContext, plan: { before: PlanId; after: PlanId }) {
  await tenant.withTenant(async (tx) => {
    await tx.tenant.update({ where: { id: tenant.tenantId }, data: { plan: plan.after } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: { plan: plan.before },
      after: { plan: plan.after },
    });
  });
}

/**
 * The new price applies from the next invoice (hypothesis: no proration); the franchise at once.
 * Before activation only the plan changes (the fee does not depend on it). Not while the first
 * month is open: it was priced with the plan; cancel and choose again.
 */
export async function changePlan(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const input = parsed(request, reply, planBody);
  if (!input) return reply;
  const { tenant, body } = input;
  const row = await readTenant(tenant);
  const contractOnly = awaitingActivation(row);
  if (!row.billingSubscriptionId && !contractOnly)
    return fail(reply, HttpStatus.conflict, ErrorCode.noSubscription);
  const professionals = await tenant.withTenant((tx) => tx.professional.count());
  if (!fitsPlan(body.plan, professionals))
    return fail(reply, HttpStatus.conflict, ErrorCode.planLimit);
  if (row.firstMonthPaymentId) return fail(reply, HttpStatus.conflict, ErrorCode.firstChargeOpen);
  try {
    const cents = subscriptionCents(body.plan, professionals);
    if (row.billingSubscriptionId)
      await provider.updateSubscriptionValue(row.billingSubscriptionId, cents);
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  await savePlan(tenant, { before: row.plan, after: body.plan });
  return { ok: true };
}

/** Each open charge of the start goes: the fee's two installments, the first month. */
async function cancelOpenCharges(
  provider: BillingProvider,
  row: { setupFeeSecondPaymentId: string | null; firstMonthPaymentId: string | null },
  fee: string | null,
) {
  // Before the fee's first payment both installments go; after it, the second stays owed.
  if (fee) await provider.cancelCharge(fee);
  if (fee && row.setupFeeSecondPaymentId) await provider.cancelCharge(row.setupFeeSecondPaymentId);
  if (row.firstMonthPaymentId) await provider.cancelCharge(row.firstMonthPaymentId);
}

/**
 * Cancelled by the customer: no more invoices; the assistant works until the paid period ends. An
 * unpaid fee (both installments) or first month goes too, so a later choice starts fresh ones.
 */
export async function cancelSubscription(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const tenant = tenantOf(request);
  const row = await readTenant(tenant);
  const fee = openFee(row);
  const subscriptionId = row.billingSubscriptionId;
  if (!subscriptionId && !fee) return fail(reply, HttpStatus.conflict, ErrorCode.noSubscription);
  try {
    await cancelOpenCharges(provider, row, fee);
    if (subscriptionId) await provider.cancelSubscription(subscriptionId);
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  await tenant.withTenant((tx) =>
    tx.tenant.update({
      where: { id: tenant.tenantId },
      data: {
        firstMonthPaymentId: null,
        ...(fee ? { setupFeePaymentId: null, setupFeeSecondPaymentId: null } : {}),
        ...(subscriptionId ? {} : { billingInvoiceUrl: null }),
      },
    }),
  );
  // Same path as the provider's SUBSCRIPTION_DELETED webhook; whichever comes first wins.
  if (subscriptionId) await markSubscriptionCancelled(request.server.db.client, subscriptionId);
  await tenant.withTenant((tx) =>
    audit(tx, tenant, { entity: ENTITY, entityId: tenant.tenantId, action: AuditAction.archive }),
  );
  return { ok: true };
}
