import { describe, expect, it } from 'vitest';
import { PaymentState, type ProviderPayment } from '../billing/provider.ts';
import { PLANS, PlanId } from '../plans.ts';
import {
  REFERRAL_DISCOUNT_PERCENT,
  afterDiscountCents,
  discountCents,
  nextCreditPayment,
  sameHolder,
} from './referral-reward.ts';

// H-74 / H-75: the reward math per plan and the anti-fraud rules. Fictitious documents only.

describe('referral discount per plan', () => {
  it('is progressive: Essencial 20%, Agenda 30%, Pro 40%, Clínica 50%', () => {
    expect(REFERRAL_DISCOUNT_PERCENT).toEqual({ essencial: 20, agenda: 30, pro: 40, clinica: 50 });
  });

  it('takes the percentage off the monthly fee of each plan, in whole cents', () => {
    const paid = Object.values(PlanId).map((plan) =>
      afterDiscountCents(PLANS[plan].monthlyCents, REFERRAL_DISCOUNT_PERCENT[plan]),
    );
    // 197,00 - 20% = 157,60; 297,00 - 30% = 207,90; 497,00 - 40% = 298,20; 697,00 - 50% = 348,50.
    expect(paid).toEqual([15_760, 20_790, 29_820, 34_850]);
  });

  it('rounds the price down, so the odd cent goes to the customer', () => {
    expect(afterDiscountCents(999, 30)).toBe(699);
    expect(discountCents(999, 30)).toBe(300);
    expect(afterDiscountCents(1, 50)).toBe(0);
    expect(discountCents(10_000, 0)).toBe(0);
  });
});

describe('same holder (anti-fraud)', () => {
  it('matches the same CPF or CNPJ', () => {
    expect(sameHolder('11144477735', '11144477735')).toBe(true);
    expect(sameHolder('11222333000181', '11222333000181')).toBe(true);
  });

  it('matches two branches of the same company (same CNPJ root)', () => {
    expect(sameHolder('11222333000181', '11222333000262')).toBe(true);
  });

  it('does not match different holders or a missing document', () => {
    expect(sameHolder('11144477735', '52998224725')).toBe(false);
    expect(sameHolder('11222333000181', '99888777000100')).toBe(false);
    expect(sameHolder(null, '11144477735')).toBe(false);
    expect(sameHolder('11144477735', null)).toBe(false);
  });
});

const invoice = (id: string, dueDate: string, extra: Partial<ProviderPayment> = {}) => ({
  id,
  customerId: 'cus_ficticio',
  subscriptionId: 'sub_ficticia',
  state: PaymentState.pending,
  dueDate,
  cents: 29_700,
  invoiceUrl: null,
  ...extra,
});

describe('which invoice takes the next credit', () => {
  it('is the earliest open subscription invoice not credited yet', () => {
    const payments = [
      invoice('pay_3', '2027-05-05'),
      invoice('pay_1', '2027-03-05', { state: PaymentState.paid }),
      invoice('pay_2', '2027-04-05'),
      invoice('chg_1', '2027-03-10', { subscriptionId: null }),
    ];
    expect(nextCreditPayment(payments, new Set())?.id).toBe('pay_2');
    expect(nextCreditPayment(payments, new Set(['pay_2']))?.id).toBe('pay_3');
  });

  it('gives none when every open invoice already has a credit (the rest wait)', () => {
    expect(nextCreditPayment([invoice('pay_2', '2027-04-05')], new Set(['pay_2']))).toBeUndefined();
    expect(nextCreditPayment([], new Set())).toBeUndefined();
  });
});
