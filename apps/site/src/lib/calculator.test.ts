import { describe, expect, it } from 'vitest';
import {
  fieldHint,
  lostRevenue,
  nextSnapshot,
  parseReais,
  readCount,
  readField,
  readReais,
  sessionsToPay,
  type CalculatorReadings,
  type CalculatorSnapshot,
} from './calculator.ts';
import { formatBrl } from './money.ts';

describe('lostRevenue', () => {
  it('multiplies the visitor inputs and sums both causes, in cents', () => {
    const result = lostRevenue({
      unansweredMessages: 20,
      bookingPercent: 10,
      noShows: 3,
      consultReais: 250,
    });
    expect(result).toEqual({ unansweredCents: 50_000, noShowCents: 75_000, totalCents: 125_000 });
  });

  it('never goes negative nor above 100% booking', () => {
    const result = lostRevenue({
      unansweredMessages: 10,
      bookingPercent: 250,
      noShows: -4,
      consultReais: 100,
    });
    expect(result).toEqual({ unansweredCents: 100_000, noShowCents: 0, totalCents: 100_000 });
  });

  it('is zero with empty inputs', () => {
    expect(
      lostRevenue({ unansweredMessages: 0, bookingPercent: 0, noShows: 0, consultReais: 0 })
        .totalCents,
    ).toBe(0);
  });
});

describe('formatBrl', () => {
  it('formats cents in Brazilian reais', () => {
    expect(formatBrl(19_700).replace(/\s/g, ' ')).toBe('R$ 197,00');
  });
});

describe('readField', () => {
  it('accepts whole numbers and flags fractions without a value', () => {
    expect(readField(2.7, 2_000)).toEqual({ issue: 'fraction' });
    expect(readField(3, 2_000)).toEqual({ value: 3, issue: 'none' });
  });

  it('flags negatives without a value', () => {
    expect(readField(-3, 100)).toEqual({ issue: 'negative' });
  });

  it('tells an empty field from a non-numeric one, without a value', () => {
    expect(readField(Number.NaN, 100, '')).toEqual({ issue: 'empty' });
    expect(readField(Number.NaN, 100, '1e')).toEqual({ issue: 'invalid' });
  });

  it('flags a value over the limit without clamping it into the total', () => {
    expect(readField(5_000, 2_000)).toEqual({ issue: 'over' });
    expect(readField(2_000, 2_000)).toEqual({ value: 2_000, issue: 'none' });
  });
});

describe('readCount', () => {
  it('reads letters the browser rejected as invalid, not empty', () => {
    expect(readCount({ valueAsNumber: Number.NaN, text: '', badInput: true }, 100)).toEqual({
      issue: 'invalid',
    });
    expect(readCount({ valueAsNumber: Number.NaN, text: '', badInput: false }, 100)).toEqual({
      issue: 'empty',
    });
    expect(readCount({ valueAsNumber: 7, text: '7', badInput: false }, 100)).toEqual({
      value: 7,
      issue: 'none',
    });
  });
});

describe('nextSnapshot', () => {
  const input = { unansweredMessages: 20, bookingPercent: 10, noShows: 2, consultReais: 250 };
  const last: CalculatorSnapshot = { input, result: lostRevenue(input) };
  const valid: CalculatorReadings = {
    unansweredMessages: readField(30, 2_000),
    bookingPercent: readField(10, 100),
    noShows: readField(1, 2_000),
    consultReais: readReais('200', 100_000),
  };

  it('computes a new snapshot when every field is accepted', () => {
    const { snapshot, stale } = nextSnapshot(valid, last);
    expect(stale).toBe(false);
    expect(snapshot.result.totalCents).toBe(80_000);
  });

  const invalidStates: [string, Partial<CalculatorReadings>][] = [
    ['negative', { noShows: readField(-1, 2_000) }],
    [
      'letters in a count',
      {
        unansweredMessages: readCount(
          { valueAsNumber: Number.NaN, text: '', badInput: true },
          2_000,
        ),
      },
    ],
    ['letters in the price', { consultReais: readReais('dez', 100_000) }],
    ['empty', { consultReais: readReais('', 100_000) }],
    ['empty count', { bookingPercent: readField(Number.NaN, 100, '') }],
    ['over the limit', { unansweredMessages: readField(5_000, 2_000) }],
    ['price over the limit', { consultReais: readReais('200.000', 100_000) }],
    ['fraction', { noShows: readField(1.5, 2_000) }],
  ];

  it.each(invalidStates)(
    'keeps the last valid snapshot, marked stale, when %s',
    (_name, broken) => {
      const { snapshot, stale } = nextSnapshot({ ...valid, ...broken }, last);
      expect(stale).toBe(true);
      expect(snapshot).toBe(last);
      expect(snapshot.result.totalCents).toBe(100_000);
      expect(formatBrl(snapshot.result.totalCents)).not.toMatch(/R\$\s0,00/);
    },
  );
});

describe('fieldHint', () => {
  const plain = (limit: string) => limit;
  it('writes a separate sentence per issue, with the limit in pt-BR', () => {
    expect(fieldHint('none', 10, plain)).toBe('');
    expect(fieldHint('negative', 10, plain)).toBe('Use um número a partir de 0.');
    expect(fieldHint('invalid', 10, plain)).toBe('Digite só números.');
    expect(fieldHint('empty', 10, plain)).toBe('Preencha este campo.');
    expect(fieldHint('fraction', 10, plain)).toBe('Use só números inteiros.');
    expect(fieldHint('over', 2_000, plain)).toBe('Use no máximo 2.000.');
    expect(fieldHint('over', 100_000, (l) => `R$ ${l}`)).toBe('Use no máximo R$ 100.000.');
  });
});

describe('parseReais', () => {
  it('reads amounts the way people type them in Brazil', () => {
    expect(parseReais('250')).toBe(250);
    expect(parseReais('250,00')).toBe(250);
    expect(parseReais('250,5')).toBe(250.5);
    expect(parseReais('1.250,50')).toBe(1250.5);
    expect(parseReais('1.250')).toBe(1250);
    expect(parseReais('R$ 250')).toBe(250);
    expect(parseReais('-3')).toBe(-3);
  });

  it('rejects what is not a number', () => {
    expect(parseReais('')).toBeNaN();
    expect(parseReais('abc')).toBeNaN();
    expect(parseReais('2,5,0')).toBeNaN();
  });
});

describe('readReais', () => {
  it('keeps cents and still flags empty, invalid and over', () => {
    expect(readReais('250,50', 100_000)).toEqual({ value: 250.5, issue: 'none' });
    expect(readReais('', 100_000).issue).toBe('empty');
    expect(readReais('dez', 100_000).issue).toBe('invalid');
    expect(readReais('200.000', 100_000).issue).toBe('over');
  });
});

describe('sessionsToPay (VEN-06)', () => {
  it('rounds up to whole sessions at the price of one session, in cents', () => {
    expect(sessionsToPay(19_700, 25_000)).toBe(1);
    expect(sessionsToPay(29_700, 25_000)).toBe(2);
    expect(sessionsToPay(49_700, 25_000)).toBe(2);
    expect(sessionsToPay(69_700, 25_000)).toBe(3);
  });

  it('is null without a session price', () => {
    expect(sessionsToPay(19_700, 0)).toBeNull();
  });
});
