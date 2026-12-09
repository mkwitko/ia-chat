import { describe, expect, it } from 'vitest';
import { acceptsLabel, toggled } from './waitlist-model';

describe('acceptsLabel (H-131)', () => {
  it('says nothing when any time works', () => {
    expect(acceptsLabel({ periods: [], weekdays: [] })).toBe('');
  });

  it('names the periods and the days, in order', () => {
    expect(acceptsLabel({ periods: ['morning'], weekdays: [3, 1] })).toBe('manhãs · seg e qua');
    expect(acceptsLabel({ periods: ['morning', 'evening'], weekdays: [] })).toBe('manhãs e noites');
    expect(acceptsLabel({ periods: [], weekdays: [1, 2, 5] })).toBe('seg, ter e sex');
  });
});

describe('toggled', () => {
  it('adds what is missing and removes what is there, without touching the input', () => {
    const list = ['morning'];
    expect(toggled(list, 'evening')).toEqual(['morning', 'evening']);
    expect(toggled(list, 'morning')).toEqual([]);
    expect(list).toEqual(['morning']);
  });
});
