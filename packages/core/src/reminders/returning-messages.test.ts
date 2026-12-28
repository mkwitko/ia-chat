import { describe, expect, it } from 'vitest';
import { AutoMessageKind } from './auto-messages.ts';
import { commonKindOf, ownTextFor, returningKindOf, skipsArrival } from './returning-messages.ts';

const kind = AutoMessageKind.reminder;
const stored = { reminder: 'Oi, {local}', reminderReturning: 'Oi de novo, {endereco}' };

describe('text for who is already a client', () => {
  it('goes only to them, and the common text covers its absence', () => {
    expect(ownTextFor({ kind, stored, returning: true })).toBe(stored.reminderReturning);
    expect(ownTextFor({ kind, stored, returning: false })).toBe(stored.reminder);
    expect(ownTextFor({ kind, stored: { reminder: 'Oi' }, returning: true })).toBe('Oi');
    expect(ownTextFor({ kind, stored: {}, returning: true })).toBeUndefined();
  });

  it('drops how to arrive only when that text left {local} out', () => {
    expect(skipsArrival({ kind, stored, returning: true })).toBe(true);
    expect(skipsArrival({ kind, stored, returning: false })).toBe(false);
    expect(skipsArrival({ kind, stored: { reminder: 'Oi' }, returning: true })).toBe(false);
    const withPlace = { reminderReturning: 'Oi, {local}' };
    expect(skipsArrival({ kind, stored: withPlace, returning: true })).toBe(false);
  });

  it('pairs each kind both ways', () => {
    for (const one of Object.values(AutoMessageKind)) {
      const other = returningKindOf(one);
      if (other) expect(commonKindOf(other)).toBe(one);
    }
    expect(commonKindOf(AutoMessageKind.satisfaction)).toBe(AutoMessageKind.satisfaction);
  });
});
