// H-72: all-pairs (pairwise) covering set. Every value of every dimension meets every value of
// every other dimension in at least one row, with far fewer rows than the cartesian product.
// Greedy and deterministic: same dimensions, same rows, so results stay comparable run to run.

export type Dimensions = Readonly<Record<string, readonly string[]>>;
export type Row = Record<string, string>;

interface Pair {
  a: string;
  va: string;
  b: string;
  vb: string;
}

const pairKey = ({ a, va, b, vb }: Pair): string => `${a}=${va}|${b}=${vb}`;

/** Every pair of values across two different dimensions, keyed in dimension order. */
export function allPairs(dims: Dimensions): Map<string, Pair> {
  const names = Object.keys(dims);
  const pairs = new Map<string, Pair>();
  names.forEach((a, index) => {
    for (const b of names.slice(index + 1)) {
      for (const va of dims[a] ?? []) {
        for (const vb of dims[b] ?? []) pairs.set(pairKey({ a, va, b, vb }), { a, va, b, vb });
      }
    }
  });
  return pairs;
}

/** The pairs a full row covers. */
export function rowPairs(dims: Dimensions, row: Row): string[] {
  const names = Object.keys(dims);
  return names.flatMap((a, index) =>
    names.slice(index + 1).map((b) => pairKey({ a, va: row[a] ?? '', b, vb: row[b] ?? '' })),
  );
}

function gain(dims: Dimensions, row: Row, uncovered: ReadonlyMap<string, Pair>): number {
  const names = Object.keys(dims).filter((name) => row[name] !== undefined);
  return names.reduce(
    (sum, a, index) =>
      sum +
      names
        .slice(index + 1)
        .filter((b) => uncovered.has(pairKey({ a, va: row[a] ?? '', b, vb: row[b] ?? '' }))).length,
    0,
  );
}

/** Starts from the first uncovered pair, then picks each other value by most new pairs. */
function nextRow(dims: Dimensions, uncovered: ReadonlyMap<string, Pair>): Row {
  const [seed] = uncovered.values();
  const row: Row = seed ? { [seed.a]: seed.va, [seed.b]: seed.vb } : {};
  for (const name of Object.keys(dims)) {
    if (row[name] !== undefined) continue;
    const values = dims[name] ?? [];
    let best = values[0] ?? '';
    let bestGain = -1;
    for (const value of values) {
      const score = gain(dims, { ...row, [name]: value }, uncovered);
      if (score > bestGain) [best, bestGain] = [value, score];
    }
    row[name] = best;
  }
  return row;
}

export function pairwise(dims: Dimensions): Row[] {
  const uncovered = allPairs(dims);
  const rows: Row[] = [];
  while (uncovered.size) {
    const row = nextRow(dims, uncovered);
    for (const key of rowPairs(dims, row)) uncovered.delete(key);
    rows.push(row);
  }
  return rows;
}

/** Size of the full cartesian product, for the report. */
export function cartesianSize(dims: Dimensions): number {
  return Object.values(dims).reduce((product, values) => product * values.length, 1);
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * N distinct (row, column) index pairs of a rows × columns grid, each row and each column used
 * as evenly as possible: i → (i mod rows, (i + ⌊i / lcm⌋) mod columns). Deterministic.
 */
export function crossSample(rows: number, columns: number, n: number): [number, number][] {
  const total = rows * columns;
  if (!total) return [];
  const lcm = total / gcd(rows, columns);
  return Array.from({ length: Math.min(n, total) }, (_, i) => [
    i % rows,
    (i + Math.floor(i / lcm)) % columns,
  ]);
}
