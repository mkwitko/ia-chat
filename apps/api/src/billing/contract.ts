import { canAddProfessional, PlanId, SELLABLE_PLANS } from '@app/core';
import { TenantStatus, type ReferralState, type SetupFee } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { fail } from './failures.ts';
import { referralPercent } from './referral-discount.ts';

// What both billing moments share (owner, 03/12/2026): choosing a plan charges the setup fee;
// turning the assistant on charges the first month and starts the subscription.

export const ENTITY = 'subscription';

/** Only plans on sale (spec 01, "Preços"): all four since 30/11/2026. */
export const planBody = z.object({ plan: z.enum(SELLABLE_PLANS) }).strict();

export interface TenantRow {
  id: string;
  name: string;
  plan: PlanId;
  status: TenantStatus;
  document: string | null;
  trialEndsAt: Date | null;
  billingEndsAt: Date | null;
  billingCustomerId: string | null;
  billingSubscriptionId: string | null;
  billingPaidDueDate: Date | null;
  setupFee: SetupFee;
  setupFeePaymentId: string | null;
  setupFeeSecondPaymentId: string | null;
  firstMonthPaymentId: string | null;
  referredByTenantId: string | null;
  referralState: ReferralState | null;
}

export interface Contract {
  plan: PlanId;
  now: Date;
  /** Professionals of the tenant: Clínica extras are priced in (H-67). */
  professionals: number;
  /** H-74: off the first month (never the fee) for a referred business; 0 otherwise. */
  referralPercent: number;
  customer: { name: string; email: string; document: string };
}

/** A plan takes the team as it is: one professional outside Clínica (H-67). */
export const fitsPlan = (plan: PlanId, professionals: number): boolean =>
  professionals === 0 || canAddProfessional(plan, professionals - 1);

/** Plan chosen and fee charged, assistant not turned on yet: no subscription, no month paid. */
export const awaitingActivation = (row: TenantRow): boolean =>
  row.billingSubscriptionId === null &&
  row.setupFeePaymentId !== null &&
  row.billingPaidDueDate === null;

/**
 * H-266: the 7 free days are still there: never turned on, never tried, nothing contracted. Whoever
 * chose a plan first pays from the start, as before.
 */
export const trialAvailable = (row: Omit<TenantRow, 'plan'>): boolean =>
  row.status === TenantStatus.setup &&
  row.trialEndsAt === null &&
  row.setupFeePaymentId === null &&
  row.billingSubscriptionId === null;

/** Courtesy account (owner, 03/12/2026): active with no subscription and no paid period ending. */
export const complimentary = (row: TenantRow): boolean =>
  row.status === TenantStatus.active &&
  row.billingSubscriptionId === null &&
  row.billingEndsAt === null;

export const readTenant = (tenant: TenantContext): Promise<TenantRow> =>
  tenant.withTenant((tx) => tx.tenant.findUniqueOrThrow({ where: { id: tenant.tenantId } }));

/**
 * The CPF/CNPJ, the team that fits the plan, the e-mail and the referral percentage (which marks a
 * same-holder referral ineligible, H-75), or the error code of what is missing.
 */
export async function prepareContract(
  request: FastifyRequest,
  { tenant, row, plan }: { tenant: TenantContext; row: TenantRow; plan: PlanId },
): Promise<{ contract: Contract } | { error: ErrorCode }> {
  if (!row.document) return { error: ErrorCode.documentRequired };
  const professionals = await tenant.withTenant((tx) => tx.professional.count());
  if (!fitsPlan(plan, professionals)) return { error: ErrorCode.planLimit };
  const { email } = await request.server.db.client.user.findUniqueOrThrow({
    where: { id: tenant.userId },
    select: { email: true },
  });
  const percent = await referralPercent(request.server.db, row, plan);
  const customer = { name: row.name, email, document: row.document };
  return {
    contract: { plan, now: new Date(), professionals, referralPercent: percent, customer },
  };
}

/** A missing CPF/CNPJ is a bad request; anything else conflicts with the account's state. */
export const failContract = (reply: FastifyReply, code: ErrorCode) =>
  fail(
    reply,
    code === ErrorCode.documentRequired ? HttpStatus.badRequest : HttpStatus.conflict,
    code,
  );
