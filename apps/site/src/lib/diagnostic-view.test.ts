import { describe, expect, it } from 'vitest';
import { formatMinutes, maskBrl } from './diagnostic-view.ts';

describe('diagnostic view', () => {
  it('masks typed digits as BRL and stays empty without digits', () => {
    expect(maskBrl('25000').cents).toBe(25_000);
    expect(maskBrl('R$ 250,00').cents).toBe(25_000);
    expect(maskBrl('abc')).toEqual({ text: '', cents: 0 });
  });

  it('formats minutes as min or h', () => {
    expect(formatMinutes(7.4)).toBe('7 min');
    expect(formatMinutes(125)).toBe('2 h 5 min');
    expect(formatMinutes(120)).toBe('2 h');
  });
});
