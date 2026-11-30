import { describe, expect, it } from 'vitest';
import { firstName } from './greeting';

describe('firstName', () => {
  it('keeps a title with the name and drops the surname', () => {
    expect(firstName('Dr. Marco Lima')).toBe('Dr. Marco');
    expect(firstName('Ana Souza')).toBe('Ana');
  });

  it('has no name for an empty one', () => {
    expect(firstName('  ')).toBeUndefined();
    expect(firstName(undefined)).toBeUndefined();
  });
});
