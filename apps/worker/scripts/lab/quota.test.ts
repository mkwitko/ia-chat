import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { LabRecord } from './job.ts';
import { addNeurons, isQuotaError, neuronsToday, quotaMessage } from './quota.ts';

// H-85: an exhausted quota stops the batch and is never recorded as a product failure.

const WORKERS_429 =
  'Workers AI 429 AiError: you have used up your daily free allocation of 10,000 neurons';
const root = mkdtempSync(join(tmpdir(), 'lab-quota-'));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

const record = (message: string | null, detail = 'x') =>
  ({
    error: message ? { source: 'simulator', message } : null,
    findings: [{ invariant: 'run_crashed', cluster: 'judge_error', detail }],
  }) as unknown as LabRecord;

describe('quota', () => {
  it('recognizes an exhausted allocation or balance, not other errors', () => {
    expect(isQuotaError(WORKERS_429)).toBe(true);
    expect(isQuotaError('Insufficient credits on the gateway')).toBe(true);
    expect(isQuotaError('tape has no model answer #3')).toBe(false);
  });

  it('finds it in the crash or in the judge error', () => {
    expect(quotaMessage(record(WORKERS_429))).toBe(WORKERS_429);
    expect(quotaMessage(record(null, WORKERS_429))).toBe(WORKERS_429);
    expect(quotaMessage(record('boom'))).toBeNull();
  });

  it('adds up the Neurons of every run of the day', () => {
    const file = join(root, 'data', 'neurons.log');
    expect(neuronsToday(new Date(), file)).toBe(0);
    addNeurons(300, new Date(), file);
    addNeurons(0, new Date(), file);
    addNeurons(150, new Date(), file);
    expect(neuronsToday(new Date(), file)).toBe(450);
  });
});
