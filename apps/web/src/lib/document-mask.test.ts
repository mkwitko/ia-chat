import { describe, expect, it } from 'vitest';
import { documentDigits, maskDocument } from './document-mask';

describe('maskDocument', () => {
  it('masks a CPF as it is typed', () => {
    expect(maskDocument('123')).toBe('123');
    expect(maskDocument('1234')).toBe('123.4');
    expect(maskDocument('1234567890')).toBe('123.456.789-0');
    expect(maskDocument('12345678901')).toBe('123.456.789-01');
  });

  it('switches to the CNPJ mask from 12 digits', () => {
    expect(maskDocument('123456789012')).toBe('12.345.678/9012');
    expect(maskDocument('12345678000195')).toBe('12.345.678/0001-95');
  });

  it('accepts pasted punctuation and drops digits past 14', () => {
    expect(maskDocument('12.345.678/0001-95999')).toBe('12.345.678/0001-95');
    expect(maskDocument('abc')).toBe('');
  });
});

describe('documentDigits', () => {
  it('keeps digits only', () => {
    expect(documentDigits('123.456.789-01')).toBe('12345678901');
  });
});
