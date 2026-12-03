import { describe, expect, it } from 'vitest';
import { formatPhone, maskPhone, phoneComplete, phoneDigits } from './phone';

describe('maskPhone', () => {
  it('masks a mobile and a landline as they are typed', () => {
    expect(maskPhone('')).toBe('');
    expect(maskPhone('1')).toBe('(1');
    expect(maskPhone('11')).toBe('(11');
    expect(maskPhone('119')).toBe('(11) 9');
    expect(maskPhone('1191234')).toBe('(11) 9123-4');
    expect(maskPhone('1131234567')).toBe('(11) 3123-4567');
    expect(maskPhone('11912345678')).toBe('(11) 91234-5678');
  });

  it('accepts a paste with +55, spaces and symbols, and stops at 11 digits', () => {
    expect(maskPhone('+55 (11) 91234-5678')).toBe('(11) 91234-5678');
    expect(maskPhone('5511912345678')).toBe('(11) 91234-5678');
    expect(maskPhone('119123456789999')).toBe('(11) 91234-5678');
    expect(maskPhone('abc')).toBe('');
  });
});

describe('phoneDigits and phoneComplete', () => {
  it('keeps national digits and knows when the number is whole', () => {
    expect(phoneDigits('(11) 91234-5678')).toBe('11912345678');
    expect(phoneComplete('(11) 9123-4')).toBe(false);
    expect(phoneComplete('(11) 3123-4567')).toBe(true);
  });
});

describe('formatPhone', () => {
  it('writes stored Brazilian numbers the way people read them', () => {
    expect(formatPhone('+5511900000000')).toBe('(11) 90000-0000');
    expect(formatPhone('+551133334444')).toBe('(11) 3333-4444');
    expect(formatPhone('5511900000000')).toBe('(11) 90000-0000');
    expect(formatPhone('+55 11 90000-0000')).toBe('(11) 90000-0000');
  });

  it('leaves other numbers as they came', () => {
    expect(formatPhone('+14155550100')).toBe('+14155550100');
    expect(formatPhone('')).toBe('');
  });
});
