import {
  dateKey,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  type BillingProvider,
  type ProviderPayment,
} from '@app/core';

const FIRST_CHARGE_DESCRIPTION = 'Taxa de implantação (parcela 1 de 2) — Consultório Aberto';
const SECOND_CHARGE_DESCRIPTION = 'Taxa de implantação (parcela 2 de 2) — Consultório Aberto';
const FEE_REFERENCE = 'setup';
const FIRST_INSTALLMENT = 1;

export const plusMonth = (date: Date): Date => {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
};

export interface FeeCharges {
  first: ProviderPayment;
  second: ProviderPayment;
}

interface FeeInput {
  tenantId: string;
  customerId: string;
  firstDue: Date;
}

/**
 * The setup fee alone (owner, 03/12/2026: no month in it), charged once when the client chooses a
 * plan, in two interest-free installments: the first due tomorrow (or when the free days end), the second a month later.
 * Either both charges exist or neither does. H-74: a referral never discounts the fee.
 */
export async function createFeeCharges(
  provider: BillingProvider,
  { tenantId, customerId, firstDue }: FeeInput,
): Promise<FeeCharges> {
  const reference = `${FEE_REFERENCE}:${tenantId}`;
  const first = await provider.createCharge({
    customerId,
    cents: SETUP_FEE_INSTALLMENT,
    dueDate: dateKey(firstDue),
    description: FIRST_CHARGE_DESCRIPTION,
    reference: `${reference}:${String(FIRST_INSTALLMENT)}`,
  });
  const second = await provider
    .createCharge({
      customerId,
      cents: SETUP_FEE_INSTALLMENT,
      dueDate: dateKey(plusMonth(firstDue)),
      description: SECOND_CHARGE_DESCRIPTION,
      reference: `${reference}:${String(SETUP_FEE_INSTALLMENTS)}`,
    })
    .catch(async (error: unknown) => {
      await provider.cancelCharge(first.id);
      throw error;
    });
  return { first, second };
}
