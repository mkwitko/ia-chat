import {
  afterDiscountCents,
  PLANS,
  SELLABLE_PLANS,
  SETUP_FEE,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  SETUP_GUARANTEE_BUSINESS_DAYS,
  subscriptionCents,
  TRIAL_CONVERSATION_CAP,
  TRIAL_DAYS,
  type BillingProvider,
} from '@app/core';
import { ReferralState, SetupFee } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { aiAllowed } from './ai-gate.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { tenantOf } from '../setup/guarded.ts';
import { cancelSubscription, changePlan } from './manage.ts';
import { activate } from './activate.ts';
import { awaitingActivation, complimentary, trialAvailable } from './contract.ts';
import { oneAtATime } from './one-at-a-time.ts';
import { subscribe } from './subscribe.ts';

const PATH = '/api/billing';
const SUBSCRIPTION_PATH = '/api/billing/subscription';
const PLAN_PATH = '/api/billing/plan';
const ACTIVATION_PATH = '/api/billing/activation';

/**
 * Spec 10, "Assinatura": see the plan, choose one (setup fee), turn the assistant on (first month),
 * change plan, cancel. Off without a provider.
 */
export function registerBillingRoutes(
  app: FastifyInstance,
  provider: BillingProvider | undefined,
): void {
  const off = (reply: FastifyReply) =>
    reply.code(HttpStatus.unavailable).send({ error: ErrorCode.billingOff });
  const manage = { preHandler: requireTenant(Permission.billingManage) };
  const write = (handler: typeof subscribe | typeof activate) =>
    oneAtATime((request, reply) => (provider ? handler(request, reply, provider) : off(reply)));
  app.get(PATH, { preHandler: requireTenant(Permission.billingRead) }, (request) =>
    readBilling(request, provider !== undefined),
  );
  app.post(SUBSCRIPTION_PATH, manage, write(subscribe));
  app.post(ACTIVATION_PATH, manage, write(activate));
  app.put(PLAN_PATH, manage, write(changePlan));
  app.delete(SUBSCRIPTION_PATH, manage, write(cancelSubscription));
}

/** H-74: still before the first month, so a referral percentage would come off it. */
const REFERRAL_OPEN: ReadonlySet<ReferralState> = new Set([
  ReferralState.signed_up,
  ReferralState.activated,
]);

function readBilling(request: FastifyRequest, enabled: boolean) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const row = await tx.tenant.findUniqueOrThrow({ where: { id: tenant.tenantId } });
    const open = row.referralState !== null && REFERRAL_OPEN.has(row.referralState);
    const referralPercent = open ? (row.referralPercent ?? 0) : 0;
    const monthCents = subscriptionCents(row.plan, await tx.professional.count());
    return {
      enabled,
      plan: row.plan,
      status: row.status,
      subscribed: row.billingSubscriptionId !== null,
      /** Courtesy account: active, nothing to charge; no plan choice. */
      complimentary: complimentary(row),
      /** H-183: when the courtesy plan ends (the panel warns from 7 days before), or null. */
      planEndsAt: row.planEndsAt,
      /** H-266: "Ligar o assistente" starts the free days; then, when they end. */
      trialAvailable: trialAvailable(row),
      trialDays: TRIAL_DAYS,
      trialConversations: TRIAL_CONVERSATION_CAP,
      trialEndsAt: row.trialEndsAt,
      documentSet: row.document !== null,
      overdueSince: row.billingOverdueSince,
      invoiceUrl: row.billingInvoiceUrl,
      endsAt: row.billingEndsAt,
      /** The setup fee, charged once (two installments) when the client chooses a plan. */
      setupFeeCents: SETUP_FEE,
      setupFeeInstallments: SETUP_FEE_INSTALLMENTS,
      setupFeeInstallmentCents: SETUP_FEE_INSTALLMENT,
      setupGuaranteeBusinessDays: SETUP_GUARANTEE_BUSINESS_DAYS,
      setupFeeDue: row.setupFee === SetupFee.due,
      /** H-114: the simulator and the other AI helpers open with the fee's first installment. */
      aiAllowed: aiAllowed(row),
      /** Plan chosen and fee charged; the first month waits for "Ligar o assistente". */
      awaitingActivation: awaitingActivation(row),
      /** The fee's first installment is charged and not paid yet. */
      setupFeeOpen: row.setupFee === SetupFee.due && row.setupFeePaymentId !== null,
      /** Activated, first month not paid yet: the assistant waits for it. */
      firstMonthOpen: row.firstMonthPaymentId !== null,
      /** What activation charges for the first month, referral discount (H-74) included. */
      firstMonthCents: afterDiscountCents(monthCents, referralPercent),
      referralPercent,
      plans: SELLABLE_PLANS.map((id) => ({ id, ...PLANS[id] })),
    };
  });
}
