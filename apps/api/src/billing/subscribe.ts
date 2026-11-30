import {
  dateKey,
  firstChargeCents,
  MS_PER_DAY,
  SETUP_FEE,
  PLANS,
  PlanId,
  previousMonth,
  SELLABLE_PLANS,
  type BillingProvider,
} from '@app/core';
import { SetupFee, TenantStatus, type Tx } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed } from '../setup/guarded.ts';
import { fail, providerFailed } from './failures.ts';

export const ENTITY = 'subscription';
const DESCRIPTION = 'Assinatura Consultório Aberto';
const FIRST_CHARGE_DESCRIPTION = 'Taxa de implantação e primeiro mês — Consultório Aberto';
const FIRST_CHARGE_REFERENCE = 'setup';

/** Only plans on sale: Pro and Clínica wait until their features exist (spec 01, "Preços"). */
export const planBody = z.object({ plan: z.enum(SELLABLE_PLANS) }).strict();

interface TenantRow {
  id: string;
  name: string;
  status: TenantStatus;
  trialEndsAt: Date | null;
  billingEndsAt: Date | null;
  billingCustomerId: string | null;
  setupFee: SetupFee;
}

interface RemoteInput {
  email: string;
  document: string;
  plan: PlanId;
  now: Date;
}

const plusMonth = (date: Date): Date => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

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

/** The one-off first charge, only while the setup fee is due; it is charged once (owner, 30/11/2026). */
async function createFirstCharge(
  provider: BillingProvider,
  row: TenantRow,
  input: RemoteInput & { customerId: string; tomorrow: Date },
) {
  if (row.setupFee !== SetupFee.due) return null;
  return provider.createCharge({
    customerId: input.customerId,
    cents: firstChargeCents(input.plan),
    dueDate: dateKey(input.tomorrow),
    description: FIRST_CHARGE_DESCRIPTION,
    reference: `${FIRST_CHARGE_REFERENCE}:${row.id}`,
  });
}

/** Customer (once), first charge (setup fee due) and subscription; the invoice link comes along. */
async function createRemote(provider: BillingProvider, row: TenantRow, input: RemoteInput) {
  const { email, document } = input;
  const customerId =
    row.billingCustomerId ??
    (await provider.createCustomer({ tenantId: row.id, name: row.name, email, document })).id;
  const tomorrow = new Date(input.now.getTime() + MS_PER_DAY);
  const charge = await createFirstCharge(provider, row, { ...input, customerId, tomorrow });
  const subscription = await provider
    .createSubscription({
      customerId,
      cents: PLANS[input.plan].monthlyCents,
      firstDueDate: firstDueDate(row, tomorrow),
      description: DESCRIPTION,
      tenantId: row.id,
    })
    .catch(async (error: unknown) => {
      // Nobody may pay a first charge that belongs to no subscription.
      if (charge) await provider.cancelCharge(charge.id);
      throw error;
    });
  const [first] = charge ? [charge] : await provider.listPayments(subscription.id);
  return {
    customerId,
    subscriptionId: subscription.id,
    invoiceUrl: first?.invoiceUrl ?? null,
    setupFeePaymentId: charge?.id ?? null,
  };
}

interface Saved {
  row: TenantRow;
  plan: PlanId;
  now: Date;
  remote: Awaited<ReturnType<typeof createRemote>>;
}

async function save(tx: Tx, tenant: TenantContext, { row, plan, now, remote }: Saved) {
  await tx.tenant.update({
    where: { id: row.id },
    data: {
      plan,
      billingCustomerId: remote.customerId,
      billingSubscriptionId: remote.subscriptionId,
      billingInvoiceUrl: remote.invoiceUrl,
      ...(remote.setupFeePaymentId ? { setupFeePaymentId: remote.setupFeePaymentId } : {}),
      billingOverdueSince: null,
      billingNoticeStep: 0,
      billingEndsAt: null,
      // Usage before subscribing is not billed as overage: counting starts with the current month.
      billingOverageThrough: previousMonth(now),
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
 * with the first month, due tomorrow; a client who already paid it (or had it waived) does not.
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
  const { email } = await request.server.db.client.user.findUniqueOrThrow({
    where: { id: tenant.userId },
    select: { email: true },
  });
  const now = new Date();
  try {
    const { document } = row;
    const remote = await createRemote(provider, row, { email, document, plan: body.plan, now });
    await tenant.withTenant((tx) => save(tx, tenant, { row, plan: body.plan, now, remote }));
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  return reply.code(HttpStatus.created).send({ ok: true });
}
