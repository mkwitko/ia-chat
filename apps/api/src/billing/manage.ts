import { subscriptionCents, type BillingProvider } from '@app/core';
import { markSubscriptionCancelled, SetupFee } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { fail, providerFailed } from './failures.ts';
import { ENTITY, fitsPlan, planBody } from './subscribe.ts';

const subscriptionOf = (request: FastifyRequest) => {
  const tenant = tenantOf(request);
  return tenant.withTenant((tx) =>
    tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: {
        plan: true,
        billingSubscriptionId: true,
        setupFee: true,
        setupFeePaymentId: true,
        setupFeeSecondPaymentId: true,
      },
    }),
  );
};

/** The unpaid first charge, if any: it was priced with the plan chosen at subscription. */
const openFirstCharge = (row: { setupFee: SetupFee; setupFeePaymentId: string | null }) =>
  row.setupFee === SetupFee.due ? row.setupFeePaymentId : null;

/**
 * The new price applies from the next invoice (hypothesis: no proration); the franchise at once.
 * Not while the first charge is open: cancel and subscribe again to pick another plan.
 */
export async function changePlan(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const input = parsed(request, reply, planBody);
  if (!input) return reply;
  const { tenant, body } = input;
  const row = await subscriptionOf(request);
  if (!row.billingSubscriptionId) return fail(reply, HttpStatus.conflict, ErrorCode.noSubscription);
  const professionals = await tenant.withTenant((tx) => tx.professional.count());
  if (!fitsPlan(body.plan, professionals))
    return fail(reply, HttpStatus.conflict, ErrorCode.planLimit);
  if (openFirstCharge(row)) return fail(reply, HttpStatus.conflict, ErrorCode.firstChargeOpen);
  try {
    const cents = subscriptionCents(body.plan, professionals);
    await provider.updateSubscriptionValue(row.billingSubscriptionId, cents);
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  await tenant.withTenant(async (tx) => {
    await tx.tenant.update({ where: { id: tenant.tenantId }, data: { plan: body.plan } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: { plan: row.plan },
      after: { plan: body.plan },
    });
  });
  return { ok: true };
}

/**
 * Cancelled by the customer: no more invoices; the assistant works until the paid period ends. An
 * unpaid first charge goes too, with the fee's second installment, so a later subscription starts
 * fresh ones.
 */
export async function cancelSubscription(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const tenant = tenantOf(request);
  const row = await subscriptionOf(request);
  if (!row.billingSubscriptionId) return fail(reply, HttpStatus.conflict, ErrorCode.noSubscription);
  const firstCharge = openFirstCharge(row);
  try {
    // Before the first payment both installments of the fee go; after it, the second stays owed.
    if (firstCharge) await provider.cancelCharge(firstCharge);
    if (firstCharge && row.setupFeeSecondPaymentId)
      await provider.cancelCharge(row.setupFeeSecondPaymentId);
    await provider.cancelSubscription(row.billingSubscriptionId);
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  if (firstCharge)
    await tenant.withTenant((tx) =>
      tx.tenant.update({
        where: { id: tenant.tenantId },
        data: { setupFeePaymentId: null, setupFeeSecondPaymentId: null },
      }),
    );
  // Same path as the provider's SUBSCRIPTION_DELETED webhook; whichever comes first wins.
  await markSubscriptionCancelled(request.server.db.client, row.billingSubscriptionId);
  await tenant.withTenant((tx) =>
    audit(tx, tenant, { entity: ENTITY, entityId: tenant.tenantId, action: AuditAction.archive }),
  );
  return { ok: true };
}
