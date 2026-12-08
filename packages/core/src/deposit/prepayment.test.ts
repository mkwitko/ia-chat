import { describe, expect, it } from 'vitest';
import {
  DepositAmountKind,
  PrepaymentMode,
  prepaymentCents,
  type PrepaymentRule,
} from './prepayment.ts';

// H-85: what the patient pays ahead comes from the catalog price and the professional's rule,
// never from the model.

const PRICE = 18_000;
const service = { priceCents: PRICE, depositCents: null, depositPercent: null };
const deposit = (rule: Partial<PrepaymentRule>): PrepaymentRule => ({
  mode: PrepaymentMode.deposit,
  amountKind: DepositAmountKind.fixed,
  fixedCents: null,
  percent: null,
  ...rule,
});

describe('prepaymentCents', () => {
  it('charges nothing when the professional turned prepayment off', () => {
    const rule = deposit({ mode: PrepaymentMode.none, fixedCents: 5_000 });
    expect(prepaymentCents(rule, { ...service, depositCents: 5_000 })).toBeNull();
  });

  it('charges the catalog price in full mode', () => {
    expect(prepaymentCents(deposit({ mode: PrepaymentMode.full }), service)).toBe(PRICE);
  });

  it('charges nothing in full mode for a free service', () => {
    const free = { ...service, priceCents: 0 };
    expect(prepaymentCents(deposit({ mode: PrepaymentMode.full }), free)).toBeNull();
  });

  it('uses the fixed default amount', () => {
    expect(prepaymentCents(deposit({ fixedCents: 5_000 }), service)).toBe(5_000);
  });

  it('never asks more than the price', () => {
    expect(prepaymentCents(deposit({ fixedCents: 50_000 }), service)).toBe(PRICE);
  });

  it('computes a percent of the price, rounded to the cent', () => {
    const rule = deposit({ amountKind: DepositAmountKind.percent, percent: 33 });
    expect(prepaymentCents(rule, { ...service, priceCents: 10_001 })).toBe(3_300);
    expect(prepaymentCents(rule, service)).toBe(5_940);
  });

  it('lets a service override the default with its own amount', () => {
    const rule = deposit({ fixedCents: 5_000 });
    expect(prepaymentCents(rule, { ...service, depositCents: 7_000 })).toBe(7_000);
  });

  it('lets a service override the default with its own percent', () => {
    const rule = deposit({ amountKind: DepositAmountKind.percent, percent: 10 });
    expect(prepaymentCents(rule, { ...service, depositPercent: 50 })).toBe(9_000);
  });

  it('charges no deposit for a service without amount and no default (H-52 behaviour)', () => {
    expect(prepaymentCents(deposit({}), service)).toBeNull();
  });

  it('charges nothing when the percent rounds to zero', () => {
    const rule = deposit({ amountKind: DepositAmountKind.percent, percent: 1 });
    expect(prepaymentCents(rule, { ...service, priceCents: 40 })).toBeNull();
  });
});
