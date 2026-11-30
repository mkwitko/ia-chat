import { describe, expect, it } from 'vitest';
import { fieldHint, lostRevenue, readField } from './calculator.ts';
import { formatBrl } from './money.ts';

describe('lostRevenue', () => {
  it('multiplies the visitor inputs and sums both causes, in cents', () => {
    const result = lostRevenue({
      unansweredMessages: 20,
      bookingPercent: 10,
      noShows: 3,
      consultReais: 250,
    });
    expect(result).toEqual({ unansweredCents: 50_000, noShowCents: 75_000, totalCents: 125_000 });
  });

  it('never goes negative nor above 100% booking', () => {
    const result = lostRevenue({
      unansweredMessages: 10,
      bookingPercent: 250,
      noShows: -4,
      consultReais: 100,
    });
    expect(result).toEqual({ unansweredCents: 100_000, noShowCents: 0, totalCents: 100_000 });
  });

  it('is zero with empty inputs', () => {
    expect(
      lostRevenue({ unansweredMessages: 0, bookingPercent: 0, noShows: 0, consultReais: 0 })
        .totalCents,
    ).toBe(0);
  });
});

describe('formatBrl', () => {
  it('formats cents in Brazilian reais', () => {
    expect(formatBrl(19_700).replace(/\s/g, ' ')).toBe('R$ 197,00');
  });
});

describe('readField', () => {
  it('floors fractions so counts stay whole, and says so', () => {
    expect(readField(2.7, 2_000)).toEqual({ value: 2, issue: 'fraction' });
    expect(readField(3, 2_000)).toEqual({ value: 3, issue: 'none' });
  });

  it('flags negatives and uses 0', () => {
    expect(readField(-3, 100)).toEqual({ value: 0, issue: 'negative' });
  });

  it('tells an empty field from a non-numeric one and uses 0', () => {
    expect(readField(Number.NaN, 100, '')).toEqual({ value: 0, issue: 'empty' });
    expect(readField(Number.NaN, 100, '1e')).toEqual({ value: 0, issue: 'invalid' });
  });

  it('clamps to the limit', () => {
    expect(readField(5_000, 2_000)).toEqual({ value: 2_000, issue: 'over' });
  });
});

describe('fieldHint', () => {
  const plain = (limit: string) => limit;
  it('writes a separate sentence per issue, with the limit in pt-BR', () => {
    expect(fieldHint('none', 10, plain)).toBe('');
    expect(fieldHint('negative', 10, plain)).toBe('Use um número a partir de 0.');
    expect(fieldHint('invalid', 10, plain)).toBe('Digite só números.');
    expect(fieldHint('empty', 10, plain)).toBe('Preencha este campo.');
    expect(fieldHint('fraction', 10, plain)).toBe('Usamos só números inteiros.');
    expect(fieldHint('over', 2_000, plain)).toBe('Usamos no máximo 2.000.');
    expect(fieldHint('over', 100_000, (l) => `R$ ${l}`)).toBe('Usamos no máximo R$ 100.000.');
  });
});
