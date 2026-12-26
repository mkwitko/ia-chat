import { MS_PER_DAY, SETUP_FEE, type BillingProvider } from '@app/core';
import { SetupFee, type Tx } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed } from '../setup/guarded.ts';
import {
  awaitingActivation,
  ENTITY,
  failContract,
  planBody,
  prepareContract,
  readTenant,
  type Contract,
  type TenantRow,
} from './contract.ts';
import { fail, providerFailed } from './failures.ts';
import { createFeeCharges, type FeeCharges } from './fee-charges.ts';
import { firstMonthDue, startFirstMonth } from './first-month.ts';

interface Moment {
  tenant: TenantContext;
  row: TenantRow;
  input: Contract;
}

/**
 * Moment 1 (owner, 03/12/2026): customer (once) and the setup fee's two installments, no month and
 * no subscription. The plan is saved; our team then sets up the consultório with the client.
 */
async function contractFee(provider: BillingProvider, { tenant, row, input }: Moment) {
  const customerId =
    row.billingCustomerId ??
    (await provider.createCustomer({ tenantId: row.id, ...input.customer })).id;
  const tomorrow = new Date(input.now.getTime() + MS_PER_DAY);
  // H-266: chosen during the free days, nothing is due before they end.
  const due = firstMonthDue(row, tomorrow);
  const fee = await createFeeCharges(provider, { tenantId: row.id, customerId, firstDue: due });
  await tenant
    .withTenant((tx) => saveContract(tx, { tenant, row, input, customerId, fee }))
    .catch(async (error: unknown) => {
      // Not saved here, nobody would match these charges: they go, and the client tries again.
      await provider.cancelCharge(fee.first.id);
      await provider.cancelCharge(fee.second.id);
      throw error;
    });
}

interface SavedContract extends Moment {
  customerId: string;
  fee: FeeCharges;
}

async function saveContract(tx: Tx, { tenant, row, input, customerId, fee }: SavedContract) {
  const { plan, referralPercent } = input;
  await tx.tenant.update({
    where: { id: row.id },
    data: {
      plan,
      billingCustomerId: customerId,
      billingInvoiceUrl: fee.first.invoiceUrl,
      setupFeePaymentId: fee.first.id,
      setupFeeSecondPaymentId: fee.second.id,
      // H-74: shown on activation, where it comes off the first month.
      ...(referralPercent > 0 ? { referralPercent } : {}),
    },
  });
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: row.id,
    action: AuditAction.create,
    after: { plan, setupFeeCents: SETUP_FEE },
  });
}

/**
 * H-266: the assistant was already on (the free days), so there is no "Ligar" left to charge the
 * month: the fee and the first month go together, both due when the free days end. Both or neither.
 */
async function contractAll(provider: BillingProvider, moment: Moment) {
  await contractFee(provider, moment);
  const row = await readTenant(moment.tenant);
  try {
    await startFirstMonth(provider, { ...moment, row });
  } catch (error) {
    for (const id of [row.setupFeePaymentId, row.setupFeeSecondPaymentId])
      if (id) await provider.cancelCharge(id);
    await moment.tenant.withTenant((tx) =>
      tx.tenant.update({
        where: { id: row.id },
        data: { setupFeePaymentId: null, setupFeeSecondPaymentId: null, billingInvoiceUrl: null },
      }),
    );
    throw error;
  }
}

/**
 * Choosing a plan. With the setup fee due, only the fee is charged (moment 1); the first month waits
 * for "Ligar o assistente". A client who already paid the fee (or had it waived) and has no
 * subscription goes straight to the first month and the subscription (moment 2).
 */
export async function subscribe(
  request: FastifyRequest,
  reply: FastifyReply,
  provider: BillingProvider,
) {
  const parsedInput = parsed(request, reply, planBody);
  if (!parsedInput) return reply;
  const { tenant, body } = parsedInput;
  const row = await readTenant(tenant);
  if (row.billingSubscriptionId || awaitingActivation(row))
    return fail(reply, HttpStatus.conflict, ErrorCode.alreadySubscribed);
  const prepared = await prepareContract(request, { tenant, row, plan: body.plan });
  if ('error' in prepared) return failContract(reply, prepared.error);
  const input = prepared.contract;
  try {
    const moment = { tenant, row, input };
    if (row.setupFee !== SetupFee.due) await startFirstMonth(provider, moment);
    else if (row.trialEndsAt) await contractAll(provider, moment);
    else await contractFee(provider, moment);
  } catch (error) {
    return providerFailed(request, reply, error);
  }
  return reply.code(HttpStatus.created).send({ ok: true });
}
