import {
  afterDiscountCents,
  dateKey,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  subscriptionCents,
  type BillingProvider,
  type ProviderPayment,
} from '@app/core';
import { SetupFee } from '@app/db';
import type { RemoteInput, TenantRow } from './subscribe.ts';

const FIRST_CHARGE_DESCRIPTION =
  'Taxa de implantação (parcela 1 de 2) e primeiro mês — Consultório Aberto';
const referralNote = (percent: number) =>
  ` (${String(percent)}% de desconto de indicação no primeiro mês)`;
const SECOND_CHARGE_DESCRIPTION = 'Taxa de implantação (parcela 2 de 2) — Consultório Aberto';
const FEE_REFERENCE = 'setup';
const FIRST_INSTALLMENT = 1;

export const plusMonth = (date: Date): Date => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

interface FeeCharges {
  first: ProviderPayment;
  second: ProviderPayment;
}

/**
 * Only while the setup fee is due (it is charged once, owner decision of 30/11/2026), in two
 * interest-free installments: the first with the first month, due tomorrow; the second alone, due
 * with the second month. Either both charges exist or neither does.
 */
export async function createFeeCharges(
  provider: BillingProvider,
  row: TenantRow,
  input: RemoteInput & { customerId: string; tomorrow: Date },
): Promise<FeeCharges | null> {
  if (row.setupFee !== SetupFee.due) return null;
  const { customerId, tomorrow } = input;
  const reference = `${FEE_REFERENCE}:${row.id}`;
  const { referralPercent: percent } = input;
  // H-74: the referral discount comes off the month only, rounded down in the client's favour.
  const month = afterDiscountCents(subscriptionCents(input.plan, input.professionals), percent);
  const first = await provider.createCharge({
    customerId,
    cents: SETUP_FEE_INSTALLMENT + month,
    dueDate: dateKey(tomorrow),
    description: FIRST_CHARGE_DESCRIPTION + (percent > 0 ? referralNote(percent) : ''),
    reference: `${reference}:${String(FIRST_INSTALLMENT)}`,
  });
  const second = await provider
    .createCharge({
      customerId,
      cents: SETUP_FEE_INSTALLMENT,
      dueDate: dateKey(plusMonth(tomorrow)),
      description: SECOND_CHARGE_DESCRIPTION,
      reference: `${reference}:${String(SETUP_FEE_INSTALLMENTS)}`,
    })
    .catch(async (error: unknown) => {
      await provider.cancelCharge(first.id);
      throw error;
    });
  return { first, second };
}

export const cancelFeeCharges = async (provider: BillingProvider, fee: FeeCharges | null) => {
  if (!fee) return;
  await provider.cancelCharge(fee.first.id);
  await provider.cancelCharge(fee.second.id);
};
