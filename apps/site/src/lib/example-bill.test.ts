import { describe, expect, it } from 'vitest';
import { exampleBill, overageExample } from './example-bill.ts';

const NBSP = /\s/g;
const PERCENT = 100;

describe('exampleBill', () => {
  it('adds the Meta estimate of 400 conversations to the Agenda plan', () => {
    const bill = exampleBill();
    expect(bill.conversations).toBe('400');
    expect(bill.planPrice.replace(NBSP, ' ')).toBe('R$ 297,00');
    expect(bill.metaAbout.replace(NBSP, ' ')).toBe('R$ 55');
    expect(bill.totalAbout.replace(NBSP, ' ')).toBe('R$ 352');
    expect(bill.freeReplies).toBe('1.000');
    expect(bill.overage).toBe('nenhum (usou 400 de 500)');
    expect(bill.planPercent).toBeGreaterThan(80);
    expect(bill.planPercent).toBeLessThan(PERCENT);
  });

  it('builds an overage month that really passes the Agenda franchise', () => {
    const example = overageExample();
    expect(example.conversations).toBe('600');
    expect(example.franchise).toBe('500');
    expect(example.over).toBe('100');
    expect(example.overage.replace(NBSP, ' ')).toBe('R$ 40,00');
    expect(example.total.replace(NBSP, ' ')).toBe('R$ 337,00');
  });
});
