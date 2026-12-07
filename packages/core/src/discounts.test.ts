import { describe, expect, it } from 'vitest';
import {
  discountOffers,
  DiscountKind,
  discountValueError,
  type DiscountRule,
} from './discounts.ts';

// H-112: the assistant states only what these rules produce; the arithmetic is ours, not the model's.

const CONSULT = { id: 's1', name: 'Consulta', priceCents: 20_000 };
const MASSAGE = { id: 's2', name: 'Massagem', priceCents: 15_000 };

const rule = (over: Partial<DiscountRule>): DiscountRule => ({
  id: 'r1',
  serviceId: null,
  kind: DiscountKind.percent,
  value: 10,
  condition: null,
  active: true,
  ...over,
});

describe('discountOffers', () => {
  it('applies a percentage to the service price, rounding the discount down', () => {
    const [offer] = discountOffers([rule({ value: 15 })], [{ ...CONSULT, priceCents: 9_999 }]);
    expect(offer).toMatchObject({ discountCents: 1_499, finalCents: 8_500 });
  });

  it('a fixed amount never takes the price below zero', () => {
    const [offer] = discountOffers([rule({ kind: DiscountKind.fixed, value: 50_000 })], [CONSULT]);
    expect(offer).toMatchObject({ discountCents: 20_000, finalCents: 0 });
  });

  it('a rule without service covers every service; one with a service covers only it', () => {
    const offers = discountOffers(
      [rule({ id: 'all' }), rule({ id: 'one', serviceId: 's2', value: 20 })],
      [CONSULT, MASSAGE],
    );
    expect(offers.map((o) => `${o.ruleId}:${o.serviceName}`)).toEqual([
      'all:Consulta',
      'all:Massagem',
      'one:Massagem',
    ]);
  });

  it('skips inactive rules and rules of services that are not offered', () => {
    const rules = [rule({ active: false }), rule({ id: 'gone', serviceId: 'archived' })];
    expect(discountOffers(rules, [CONSULT])).toEqual([]);
  });

  it('carries the owner condition as written', () => {
    const [offer] = discountOffers([rule({ condition: 'pagamento à vista' })], [CONSULT]);
    expect(offer?.condition).toBe('pagamento à vista');
  });
});

describe('discountValueError', () => {
  it('accepts 1 to 99 percent and any positive cents', () => {
    expect(discountValueError(DiscountKind.percent, 99)).toBeNull();
    expect(discountValueError(DiscountKind.fixed, 1)).toBeNull();
  });

  it('rejects 0, 100 percent and fractions', () => {
    expect(discountValueError(DiscountKind.percent, 0)).not.toBeNull();
    expect(discountValueError(DiscountKind.percent, 100)).not.toBeNull();
    expect(discountValueError(DiscountKind.fixed, 10.5)).not.toBeNull();
  });
});
