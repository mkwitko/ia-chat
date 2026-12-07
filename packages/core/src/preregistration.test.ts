import { describe, expect, it } from 'vitest';
import { cleanBirthDate, missingFields, PREREG_FIELDS, PreregField } from './preregistration.ts';

const NOW = new Date('2027-01-10T12:00:00Z');
const EMPTY = { name: null, birthDate: null, heardFrom: null };

describe('cleanBirthDate', () => {
  it('accepts a real past date', () => {
    expect(cleanBirthDate('1988-03-09', NOW)).toBe('1988-03-09');
  });

  it.each(['2027-02-01', '1850-01-01', '1988-02-31', 'ontem', ''])('refuses %s', (value) => {
    expect(cleanBirthDate(value, NOW)).toBeNull();
  });
});

describe('missingFields', () => {
  it('asks everything configured for a new contact', () => {
    expect(missingFields(PREREG_FIELDS, EMPTY)).toEqual(PREREG_FIELDS);
  });

  it('a first name alone still lacks the full name', () => {
    const only = [PreregField.fullName];
    expect(missingFields(only, { ...EMPTY, name: 'Ana' })).toEqual(only);
    expect(missingFields(only, { ...EMPTY, name: 'Ana Souza' })).toEqual([]);
  });

  it('skips what is on file and what is not configured', () => {
    const known = { name: 'Ana Souza', birthDate: new Date('1988-03-09'), heardFrom: null };
    expect(missingFields(PREREG_FIELDS, known)).toEqual([PreregField.heardFrom]);
    expect(missingFields([PreregField.birthDate], known)).toEqual([]);
  });
});
