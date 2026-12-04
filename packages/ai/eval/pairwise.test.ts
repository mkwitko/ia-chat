import { describe, expect, it } from 'vitest';
import { MATRIX } from './matrix.ts';
import { allPairs, cartesianSize, crossSample, pairwise, rowPairs } from './pairwise.ts';

const DIMS = { a: ['1', '2', '3'], b: ['x', 'y'], c: ['p', 'q', 'r'], d: ['on', 'off'] };

function uncoveredBy(dims: typeof DIMS | typeof MATRIX, rows: ReturnType<typeof pairwise>) {
  const covered = new Set(rows.flatMap((row) => rowPairs(dims, row)));
  return [...allPairs(dims).keys()].filter((key) => !covered.has(key));
}

describe('pairwise generator', () => {
  it('covers every pair of values with fewer rows than the product', () => {
    const rows = pairwise(DIMS);
    expect(uncoveredBy(DIMS, rows)).toEqual([]);
    expect(rows.length).toBeLessThan(cartesianSize(DIMS));
    expect(rows.length).toBeGreaterThanOrEqual(9);
  });

  it('covers every pair of the configuration matrix and is deterministic', () => {
    const rows = pairwise(MATRIX);
    expect(uncoveredBy(MATRIX, rows)).toEqual([]);
    expect(pairwise(MATRIX)).toEqual(rows);
    expect(rows.length).toBeLessThan(20);
    const byText = (a: string, b: string) => a.localeCompare(b);
    for (const row of rows)
      expect(Object.keys(row).sort(byText)).toEqual(Object.keys(MATRIX).sort(byText));
  });
});

describe('cross sample', () => {
  it('picks distinct cells, balanced per row and column', () => {
    const picks = crossSample(12, 30, 150);
    expect(new Set(picks.map(([r, c]) => `${String(r)},${String(c)}`)).size).toBe(150);
    const perRow = new Map<number, number>();
    for (const [r] of picks) perRow.set(r, (perRow.get(r) ?? 0) + 1);
    expect(Math.max(...perRow.values()) - Math.min(...perRow.values())).toBeLessThanOrEqual(1);
  });

  it('returns the whole grid when N covers it', () => {
    const picks = crossSample(4, 6, 1000);
    expect(new Set(picks.map(([r, c]) => `${String(r)},${String(c)}`)).size).toBe(24);
  });
});
