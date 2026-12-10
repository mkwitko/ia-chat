import { describe, expect, it } from 'vitest';
import { overlaps, rateText, wilson } from './wilson.ts';

// The 95% Wilson interval of a pass rate: the 08/12/2026 runs (59%, 64%, 53%) all overlap.

describe('wilson', () => {
  it('matches the known interval of 40/68', () => {
    const { low, high } = wilson(40, 68);
    expect(low).toBeCloseTo(0.469, 2);
    expect(high).toBeCloseTo(0.697, 2);
  });

  it('stays inside 0..1 at the edges', () => {
    expect(wilson(0, 10).low).toBe(0);
    expect(wilson(10, 10).high).toBeCloseTo(1, 10);
  });

  it('has no interval without data', () => {
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
  });

  it('says when two rates may differ only by chance', () => {
    expect(overlaps(wilson(40, 68), wilson(20, 38))).toBe(true);
    expect(overlaps(wilson(5, 50), wilson(45, 50))).toBe(false);
  });

  it('writes the rate with its range', () => {
    expect(rateText(40, 68)).toBe('40/68 (59%, faixa 47–70%)');
  });
});
