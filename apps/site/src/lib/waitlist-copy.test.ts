import { describe, expect, it } from 'vitest';
import { isCompleteEmail } from './waitlist-copy.ts';

describe('isCompleteEmail', () => {
  it('accepts addresses with a dotted domain', () => {
    expect(isCompleteEmail('ana@exemplo.com')).toBe(true);
    expect(isCompleteEmail(' ana.lima@clinica.com.br ')).toBe(true);
  });

  it('refuses a domain without a dot or ending', () => {
    expect(isCompleteEmail('ana@exemplo')).toBe(false);
    expect(isCompleteEmail('ana@exemplo.')).toBe(false);
    expect(isCompleteEmail('ana@.com')).toBe(false);
    expect(isCompleteEmail('ana@exemplo.c')).toBe(false);
    expect(isCompleteEmail('anaexemplo.com')).toBe(false);
  });
});
