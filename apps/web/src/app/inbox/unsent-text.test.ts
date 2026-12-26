import { describe, expect, it } from 'vitest';
import { unsentText } from './unsent-text';

describe('unsentText', () => {
  it('keeps each conversation its own reply', () => {
    unsentText.keep('ana', 'Oi, Ana');
    expect(unsentText.of('bruno')).toBe('');
    unsentText.keep('bruno', 'Oi, Bruno');
    expect(unsentText.of('ana')).toBe('Oi, Ana');
    unsentText.keep('ana', '');
    expect(unsentText.of('ana')).toBe('');
    expect(unsentText.of('bruno')).toBe('Oi, Bruno');
  });
});
