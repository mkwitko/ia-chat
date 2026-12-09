import { describe, expect, it } from 'vitest';
import { attendedLabel, firstName } from './attended.ts';

describe('attendedLabel (H-155)', () => {
  it.each([
    [{ contact: 'Carlos', attendee: 'Ana' }, 'Ana (marcado por Carlos)'],
    [{ contact: 'Carlos', attendee: null }, 'Carlos'],
    [{ contact: null, attendee: 'Ana' }, 'Ana'],
    [{ contact: null, attendee: null }, null],
  ])('%j', (input, label) => {
    expect(attendedLabel(input)).toBe(label);
  });

  it('takes the first word of a name', () => {
    expect(firstName('Ana Teste')).toBe('Ana');
  });
});
