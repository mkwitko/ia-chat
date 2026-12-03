import { describe, expect, it } from 'vitest';
import { centsToInput, formatCents, maskReais, parseReais } from './money';

describe('parseReais', () => {
  it('reads what the professional types', () => {
    expect(parseReais('180')).toBe(18000);
    expect(parseReais('180,5')).toBe(18050);
    expect(parseReais('R$ 1.200,00')).toBe(120000);
    expect(parseReais('R$ 180,')).toBe(18000);
    expect(parseReais(' 0 ')).toBe(0);
  });

  it('reads the currency format with its non-breaking space', () => {
    expect(parseReais(formatCents(123456))).toBe(123456);
  });

  it('refuses what is not a price', () => {
    expect(parseReais('')).toBeNull();
    expect(parseReais('cento e oitenta')).toBeNull();
    expect(parseReais('180.50')).toBeNull();
    expect(parseReais('-10')).toBeNull();
  });
});

describe('maskReais', () => {
  it('masks as the professional types', () => {
    expect(maskReais('')).toBe('');
    expect(maskReais('1')).toBe('R$ 1');
    expect(maskReais('1200')).toBe('R$ 1.200');
    expect(maskReais('R$ 1.200,')).toBe('R$ 1.200,');
    expect(maskReais('R$ 1.200,5')).toBe('R$ 1.200,5');
    expect(maskReais(',5')).toBe('R$ 0,5');
  });

  it('keeps the value of a paste with symbols, and caps digits', () => {
    expect(maskReais('R$ 180,00')).toBe('R$ 180,00');
    expect(maskReais('R$ 1.234,567')).toBe('R$ 1.234,56');
    expect(maskReais('0080')).toBe('R$ 80');
    expect(maskReais('123456789')).toBe('R$ 1.234.567');
    expect(maskReais('abc')).toBe('');
  });

  it('always yields something parseReais reads', () => {
    for (const typed of ['7', '1234567', 'R$ 12,3', '9,99,9']) {
      expect(parseReais(maskReais(typed))).not.toBeNull();
    }
  });
});

describe('centsToInput', () => {
  it('round-trips the editable form, cents included', () => {
    expect(centsToInput(18050)).toBe('R$ 180,50');
    expect(centsToInput(18005)).toBe('R$ 180,05');
    expect(centsToInput(18000)).toBe('R$ 180');
    expect(centsToInput(123456)).toBe('R$ 1.234,56');
    expect(parseReais(centsToInput(18050))).toBe(18050);
    expect(parseReais(centsToInput(1))).toBe(1);
  });
});
