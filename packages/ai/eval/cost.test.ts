import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as z from 'zod';
import { describe, expect, it } from 'vitest';
import { createBudget } from './budget.ts';
import {
  callCost,
  DEFAULT_JUDGE,
  DEFAULT_PATIENT,
  estimateLines,
  freeDays,
  perDayLine,
} from './cost.ts';
import { appendRecord, readRecords } from './jsonl.ts';

describe('eval cost', () => {
  it('bills Workers AI in Neurons and gateway models in dollars', () => {
    expect(callCost(DEFAULT_JUDGE, { input: 1_000_000, output: 0 })).toEqual({
      neurons: 26_668,
      microUsd: 0n,
    });
    expect(callCost(DEFAULT_PATIENT, { input: 1000, output: 100 }).neurons).toBe(8); // 4.1 + 3.5
    expect(callCost('openai/gpt-6-luna', { input: 1_000_000, output: 1_000_000 })).toEqual({
      neurons: 0,
      microUsd: 600_000n,
    });
    expect(() => callCost('@cf/unknown', { input: 1, output: 1 })).toThrow(/NEURON_PRICES/);
  });

  it('prints each role and the days of free allocation', () => {
    const lines = estimateLines([
      { role: 'juiz', model: DEFAULT_JUDGE, calls: 100, inputPerCall: 3500, outputPerCall: 200 },
      {
        role: 'assistente',
        model: 'openai/gpt-6-luna',
        calls: 10,
        inputPerCall: 1000,
        outputPerCall: 100,
      },
    ]);
    expect(lines[0]).toContain('13430 Neurons');
    expect(lines.at(-1)).toBe(
      'Total: 13430 Neurons (2 dia(s) da cota grátis de 10000/dia) + US$ 0.0015 no gateway',
    );
    expect(freeDays(0)).toBe(0);
    expect(perDayLine(135, 'caso')).toBe(
      'Cabem 74 caso(s) por dia na cota grátis (135 Neurons cada).',
    );
  });
});

describe('eval budget', () => {
  it('stops before the next item would pass the Neuron or dollar ceiling', async () => {
    const budget = createBudget({ maxNeurons: 100, maxUsd: 0.001 });
    const chat = budget.metered(DEFAULT_JUDGE, () =>
      Promise.resolve({ text: '{}', usage: { input: 3000, output: 0 } }),
    );
    await chat({ system: '', prompt: '' }); // 81 Neurons
    expect(budget.stopReason({ neurons: 10, microUsd: 0n })).toBeNull();
    expect(budget.stopReason({ neurons: 20, microUsd: 0n })).toMatch(/00:00 UTC/);
    expect(budget.stopReason({ neurons: 0, microUsd: 2000n })).toMatch(/US\$ 0.00/);
  });

  it('counts dollars spent elsewhere', () => {
    const budget = createBudget({ maxNeurons: 0, maxUsd: 1, otherMicroUsd: () => 1_000_000n });
    expect(budget.stopReason({ neurons: 0, microUsd: 1n })).toMatch(/US\$ 1.00/);
  });
});

describe('budget holds (H-99)', () => {
  const cost = (microUsd: bigint) => ({ neurons: 0, microUsd });

  it('a started item keeps room for its judge; no new item starts into that room', () => {
    const budget = createBudget({ maxNeurons: 0, maxUsd: 0.001 }); // 1000 micro-USD
    const first = budget.reserve(cost(600n));
    expect(budget.stopReason(cost(600n))).toMatch(/US\$ 0.00/);
    let used = cost(0n);
    first.meter(() => used);
    budget.record(cost(400n));
    used = cost(400n);
    // 200 still held for the judge: a 300 judge fits, nothing else of 600 starts.
    expect(first.stopReason(cost(300n))).toBeNull();
    expect(budget.stopReason(cost(600n))).toMatch(/US\$ 0.00/);
    first.release();
    expect(budget.stopReason(cost(600n))).toBeNull();
  });

  it("one item's turn check sees the other item's unspent hold", () => {
    const budget = createBudget({ maxNeurons: 0, maxUsd: 0.001 });
    const a = budget.reserve(cost(500n));
    const b = budget.reserve(cost(500n));
    expect(a.stopReason(cost(0n))).toBeNull();
    budget.record(cost(100n)); // an outside call, on no item's meter
    expect(b.stopReason(cost(0n))).toMatch(/US\$ 0.00/);
  });
});

describe('result file', () => {
  it('appends and reads back one record per line', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'eval-')), 'out.jsonl');
    expect(readRecords(file, z.object({ id: z.string() }))).toEqual([]);
    appendRecord(file, { id: 'a' });
    appendRecord(file, { id: 'b' });
    expect(readRecords(file, z.object({ id: z.string() })).map((r) => r.id)).toEqual(['a', 'b']);
  });
});
