import { describe, expect, it } from 'vitest';
import { Feature } from '../features.ts';
import { ReadingKind, cleanReading, matchReceipt, readingKindsFor } from './reading.ts';

// H-53: what the image reader may return, and the receipt-to-deposit match. Fictitious data.

const NOW = new Date('2027-01-01T12:10:00Z');
const deposit = (id: string, amountCents: number, expiresAt = '2027-01-01T12:30:00Z') => ({
  id,
  amountCents,
  createdAt: new Date('2027-01-01T12:00:00Z'),
  expiresAt: new Date(expiresAt),
});
const KEY = 'pix@exemplo.com';

describe('readingKindsFor', () => {
  it('maps each enabled feature to the kind it reads', () => {
    expect(readingKindsFor([Feature.ocrPixReceipt, Feature.audioTranscription])).toEqual([
      ReadingKind.pixReceipt,
    ]);
    expect(readingKindsFor([])).toEqual([]);
  });
});

describe('cleanReading', () => {
  const blank = { amountCents: null, date: null, payee: null, pixKey: null };

  it('keeps a receipt only when its kind is enabled and the amount is a positive integer', () => {
    const raw = { ...blank, kind: ReadingKind.pixReceipt, amountCents: 5_000, date: '2027-01-01' };
    expect(cleanReading(raw, [ReadingKind.pixReceipt])).toMatchObject({ amountCents: 5_000 });
    expect(cleanReading(raw, [])).toBeNull();
    expect(cleanReading({ ...raw, amountCents: -1 }, [ReadingKind.pixReceipt])).toBeNull();
  });

  it('drops "other" and unknown dates', () => {
    expect(
      cleanReading({ ...blank, kind: ReadingKind.other }, [ReadingKind.pixReceipt]),
    ).toBeNull();
    const raw = { ...blank, kind: ReadingKind.pixReceipt, amountCents: 5_000, date: '31/02' };
    expect(cleanReading(raw, [ReadingKind.pixReceipt])?.date).toBeNull();
  });
});

describe('matchReceipt', () => {
  const receipt = { amountCents: 5_000, date: '2027-01-01', pixKey: KEY };

  it('matches the pending deposit with the same amount', () => {
    const found = matchReceipt(receipt, {
      deposits: [deposit('a', 4_000), deposit('b', 5_000)],
      pixKey: KEY,
      now: NOW,
    });
    expect(found).toBe('b');
  });

  it('prefers the deadline that comes first when two match', () => {
    const deposits = [deposit('late', 5_000, '2027-01-01T13:00:00Z'), deposit('soon', 5_000)];
    expect(matchReceipt(receipt, { deposits, pixKey: KEY, now: NOW })).toBe('soon');
  });

  it('refuses another amount, another key, or a date far from the booking', () => {
    const deposits = [deposit('a', 5_000)];
    expect(
      matchReceipt({ ...receipt, amountCents: 5_001 }, { deposits, pixKey: KEY, now: NOW }),
    ).toBeNull();
    expect(
      matchReceipt(
        { ...receipt, pixKey: 'outra@exemplo.com' },
        { deposits, pixKey: KEY, now: NOW },
      ),
    ).toBeNull();
    expect(
      matchReceipt({ ...receipt, date: '2026-12-20' }, { deposits, pixKey: KEY, now: NOW }),
    ).toBeNull();
  });

  it('accepts a receipt without key or date (many banks hide them) when the amount matches', () => {
    const deposits = [deposit('a', 5_000)];
    expect(
      matchReceipt(
        { amountCents: 5_000, date: null, pixKey: null },
        { deposits, pixKey: KEY, now: NOW },
      ),
    ).toBe('a');
  });

  it('compares phone and document keys by their digits', () => {
    const deposits = [deposit('a', 5_000)];
    const phone = { ...receipt, pixKey: '(11) 99999-0000' };
    expect(matchReceipt(phone, { deposits, pixKey: '+5511999990000', now: NOW })).toBe('a');
  });
});
