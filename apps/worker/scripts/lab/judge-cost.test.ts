import { createBudget } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { chargingStore } from './review-judge.ts';

// H-99: two conversations judged at once each get only their own judge calls in the record.

const entry = (tenantId: string, costMicroUsd: bigint) => ({
  tenantId,
  task: 'lab_judge',
  provider: 'openai',
  model: 'm',
  inputTokens: 1,
  cachedInputTokens: 0,
  outputTokens: 1,
  costMicroUsd,
});

describe('judge cost per conversation', () => {
  it('keeps one sum per lab tenant and the whole spend in the budget', async () => {
    const budget = createBudget({ maxUsd: 1, maxNeurons: 0 });
    const { store, spentBy } = chargingStore(budget, undefined);
    const before = spentBy('a');
    await Promise.all([store.record(entry('a', 300n)), store.record(entry('b', 500n))]);
    await store.record(entry('a', 200n));
    expect(spentBy('a') - before).toBe(500n);
    expect(spentBy('b')).toBe(500n);
    expect(budget.spent().microUsd).toBe(1000n);
  });
});
