import {
  addDaysUtc,
  addMonthsUtc,
  planTermDaysSchema,
  planTermMonthsSchema,
  SELLABLE_PLANS,
} from '@app/core';
import { Autonomy, Plan, SetupFee, TenantStatus } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import { notFound } from '../setup/guarded.ts';
import { auditOperator, OperatorAction } from './grants.ts';

// Owner, 09/12/2026: while Asaas is not live, the operator opens an account by hand (a waiver, or
// money received outside). The result is a courtesy account: active, no subscription, no invoice,
// until the end date (H-169), when the worker's sweep restricts it (no automatic charge).

/** The two ways to settle the setup fee by hand: forgive it, or it was received outside. */
const MANUAL_FEES = [SetupFee.waived, SetupFee.paid] as const;

export const courtesySchema = z
  .object({
    plan: z.enum(SELLABLE_PLANS),
    setupFee: z.enum(MANUAL_FEES),
    // H-169: how long the plan holds; the operator always chooses it, in months or in free days.
    months: planTermMonthsSchema.optional(),
    days: planTermDaysSchema.optional(),
  })
  .strict()
  .refine((input) => (input.months === undefined) !== (input.days === undefined));

const paramsSchema = z.object({ tenantId: z.uuid() });

/** H-242: an account whose trial or plan ended came back "active" with the assistant still off. */
const autonomyAfter = ({ status, autonomy }: { status: TenantStatus; autonomy: Autonomy }) =>
  status === TenantStatus.restricted && autonomy === Autonomy.off ? Autonomy.approve : autonomy;

const endOf = ({ days, months }: { days?: number | undefined; months?: number | undefined }) =>
  days ? addDaysUtc(new Date(), days) : addMonthsUtc(new Date(), months ?? 0);

/** Sets plan and setup fee and turns the account on. Refused when Asaas already bills it. */
export async function grantCourtesy(request: FastifyRequest, reply: FastifyReply) {
  const params = paramsSchema.safeParse(request.params);
  const input = courtesySchema.safeParse(request.body);
  if (!params.success || !input.success) {
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  }
  const { tenantId } = params.data;
  const { db } = request.server;
  const tenant = await db.client.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) return notFound(reply);
  if (tenant.billingSubscriptionId) {
    return reply.code(HttpStatus.conflict).send({ error: ErrorCode.alreadySubscribed });
  }
  const { plan, setupFee, months, days } = input.data;
  const planEndsAt = endOf({ days, months });
  const operatorId = request.operator?.userId;
  if (!operatorId) throw new Error('operator guard missing');
  await db.client.tenant.update({
    where: { id: tenantId },
    data: {
      autonomy: autonomyAfter(tenant),
      plan: Plan[plan],
      setupFee,
      status: TenantStatus.active,
      planEndsAt,
      // H-183: a new end date starts the owner's end-of-plan notices over.
      planNoticeWeekSentAt: null,
      planNoticeDaySentAt: null,
      planNoticeEndedSentAt: null,
    },
  });
  await db.withTenant(tenantId, (tx) =>
    auditOperator(tx, {
      tenantId,
      operatorId,
      action: OperatorAction.courtesy,
      details: { plan, setupFee, months, days, endsAt: planEndsAt.toISOString() },
    }),
  );
  return { plan, setupFee, status: TenantStatus.active, planEndsAt: planEndsAt.toISOString() };
}
