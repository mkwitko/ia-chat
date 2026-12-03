import {
  dateKey,
  MS_PER_DAY,
  SETUP_FEE,
  PlanId,
  previousMonth,
  SELLABLE_PLANS,
  subscriptionCents,
  canAddProfessional,
  type BillingProvider,
} from '@app/core';
import { ReferralState, SetupFee, TenantStatus, type Tx } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed } from '../setup/guarded.ts';
import { fail, providerFailed } from './failures.ts';
import { cancelFeeCharges, createFeeCharges, plusMonth } from './fee-charges.ts';
import { referralPercent } from './referral-discount.ts';

export const ENTITY = 'subscription';
const DESCRIPTION = 'Assinatura Consultório Aberto';

/** Only plans on sale (spec 01, "Preços"): all four since 30/11/2026. */
export const planBody = z.object({ plan: z.enum(SELLABLE_PLANS) }).strict();

export interface TenantRow {
  id: string;
  name: string;
  status: TenantStatus;
  trialEndsAt: Date | null;
  billingEndsAt: Date | null;
  billingCustomerId: string | null;
  setupFee: SetupFee;
}

export interface RemoteInput {
  email: string;
  document: string;
  plan: PlanId;
  now: Date;
  /** Professionals of the tenant: Clínica extras are priced in (H-67). */
  professionals: number;
  /** H-74: off the first month (never the fee) for a referred business; 0 otherwise. */
  referralPercent: number;
}

/** A plan takes the team as it is: one professional outside Clínica (H-67). */
export const fitsPlan = (plan: PlanId, professionals: number): boolean =>
  professionals === 0 || canAddProfessional(plan, professionals - 1);

/**
 * With the setup fee due, the first charge (fee + first month) falls due tomorrow and the
 * subscription's first invoice a month later. Otherwise after a legacy trial or a period already
 * paid before a cancellation; at least tomorrow.
 */
const firstDueDate = (row: TenantRow, tomorrow: Date): string => {
  if (row.setupFee === SetupFee.due) return dateKey(plusMonth(tomorrow));
  const dates = [row.trialEndsAt, row.billingEndsAt].filter((date) => date !== null);
  return dateKey(new Date(Math.max(tomorrow.getTime(), ...dates.map((date) => date.getTime()))));
};

/** Customer (once), fee charges (setup fee due) and subscription; the invoice link comes along. */
async function createRemote(provider: BillingProvider, row: TenantRow, input: RemoteInput) {
  const { email, document } = input;
  const customerId =
    row.billingCustomerId ??
    (await provider.createCustomer({ tenantId: row.id, name: row.name, email, document })).id;
  const tomorrow = new Date(input.now.getTime() + MS_PER_DAY);
  const fee = await createFeeCharges(provider, row, { ...input, customerId, tomorrow });
  const subscription = await provider
    .createSubscription({
      customerId,
      cents: subscriptionCents(input.plan, input.professionals),
      firstDueDate: firstDueDate(row, tomorrow),
      description: DESCRIPTION,
      tenantId: row.id,
    })
    .catch(async (error: unknown) => {
      // Nobody may pay a fee charge that belongs to no subscription.
      await cancelFeeCharges(provider, fee);
      throw error;
    });
  const [first] = fee ? [fee.first] : await provider.listPayments(subscription.id);
  return {
    customerId,
    subscriptionId: subscription.id,
    invoiceUrl: first?.invoiceUrl ?? null,
    setupFeePaymentId: fee?.first.id ?? null,
    setupFeeSecondPaymentId: fee?.second.id ?? null,
  };
}

interface Saved {
  row: TenantRow;
  plan: PlanId;
  now: Date;
  remote: Awaited<ReturnType<typeof createRemote>>;
  referralPercent: number;
}

async function save(tx: Tx, tenant: TenantContext, saved: Saved) {
  const { row, plan, now, remote, referralPercent } = saved;
  await tx.tenant.update({
    where: { id: row.id },
    data: {
      plan,
      billingCustomerId: remote.customerId,
      billingSubscriptionId: remote.subscriptionId,
      billingInvoiceUrl: remote.invoiceUrl,
      ...(remote.setupFeePaymentId
        ? {
            setupFeePaymentId: remote.setupFeePaymentId,
            setupFeeSecondPaymentId: remote.setupFeeSecondPaymentId,
          }
        : {}),
      billingOverdueSince: null,
      billingNoticeStep: 0,
      billingEndsAt: null,
      // Usage before subscribing is not billed as overage: counting starts with the current month.
      billingOverageThrough: previousMonth(now),
      // H-76: a referred business that chose a plan "ativou"; it "assinou" with the first payment.
      ...(referralPercent > 0 ? { referralState: ReferralState.activated, referralPercent } : {}),
      // A cancelled tenant waits for its first payment in restricted mode.
      ...(row.status === TenantStatus.cancelled ? { status: TenantStatus.restricted } : {}),
    },
  });
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: row.id,
    action: AuditAction.create,
    after: { plan, setupFeeCents: remote.setupFeePaymentId ? SETUP_FEE : 0 },
  });
}

/**
 * The tenant stays as it is until the webhook confirms the first payment (a setup tenant stays in
 * setup with the assistant off, a restricted one stays restricted). A new client pays the setup fee
 * in two installments with the first two months; a client who already paid it (or had it waived)
 * does not.
 */
export async function subscribe(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const input = parsed(request, reply, planBody);
  if (!input) return reply;
  const { tenant, body } = input;
  const row = await tenant.withTenant((tx) =>
    tx.tenant.findUniqueOrThrow({ where: { id: tenant.tenantId } }),
  );
  if (row.billingSubscriptionId)
    return fail(reply, HttpStatus.conflict, ErrorCode.alreadySubscribed);
  if (!row.document) return fail(reply, HttpStatus.badRequest, ErrorCode.documentRequired);
  const professionals = await tenant.withTenant((tx) => tx.professional.count());
  if (!fitsPlan(body.plan, professionals))
    return fail(reply, HttpStatus.conflict, ErrorCode.planLimit);
  const { email } = await request.server.db.client.user.findUniqueOrThrow({
    where: { id: tenant.userId },
    select: { email: true },
  });
  const now = new Date();
  const { document } = row;
  const percent = await referralPercent(request.server.db, row, body.plan);
  try {
    const remote = await createRemote(provider, row, {
      email,
      document,
      plan: body.plan,
      now,
      professionals,
      referralPercent: percent,
    });
    const saved = { row, plan: body.plan, now, remote, referralPercent: percent };
    await tenant.withTenant((tx) => save(tx, tenant, saved));
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  return reply.code(HttpStatus.created).send({ ok: true });
}
