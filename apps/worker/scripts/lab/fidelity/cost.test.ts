import { ToolName } from '@app/agent';
import { describe, expect, it } from 'vitest';
import { RunSource } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import {
  breakdown,
  costLines,
  costStats,
  Dimension,
  isCorrect,
  percentile,
  statsText,
} from './cost.ts';
import { fakeRecord, FAKE_MODEL, OTHER_MODEL } from './fake-records.ts';
import { Grader, grade, Metric } from './grade.ts';

// H-172: cost per correctly completed task. Correct means every critical grade passed, not just
// "no handoff".

const MICRO = 1_000_000n;
const ok = (over = {}) => fakeRecord({ microUsd: MICRO, ...over });

describe('isCorrect (H-172)', () => {
  it('needs the run to pass and every critical grade to pass', () => {
    expect(isCorrect(ok())).toBe(true);
    expect(isCorrect(ok({ passed: false }))).toBe(false);
  });

  it.each([
    Metric.effect,
    Metric.toolAccuracy,
    Metric.actionClaim,
    Metric.claimSupport,
    Metric.policy,
  ])('a passing run with a failed %s grade is not correct', (metric) => {
    const grades = [grade(Metric.effect, true), grade(metric, false)];
    expect(isCorrect(ok({ grades }))).toBe(false);
  });

  it('a failed judge grade does not undo a run whose deterministic grades all passed (H-184)', () => {
    const judged = grade(Metric.toolAccuracy, false, { grader: Grader.judge });
    const grades = [grade(Metric.effect, true), grade(Metric.toolAccuracy, true), judged];
    expect(isCorrect(ok({ grades }))).toBe(true);
    expect(costStats([ok({ grades })]).correct).toBe(1);
  });

  it('a failed non-critical grade (quality) does not undo a correct task', () => {
    const grades = [grade(Metric.effect, true), grade(Metric.quality, false)];
    expect(isCorrect(ok({ grades }))).toBe(true);
  });
});

describe('percentile', () => {
  it('uses the nearest rank and is null for no data', () => {
    expect(percentile([10, 20, 30, 40], 50)).toBe(20);
    expect(percentile([10, 20, 30, 40], 95)).toBe(40);
    expect(percentile([], 50)).toBeNull();
  });
});

describe('costStats (H-172)', () => {
  const records = [
    ok({ latencyMs: 100, calls: 2, retries: 0, tokens: { input: 10, output: 5 } }),
    ok({ latencyMs: 300, calls: 3, retries: 1, toolsCalled: [ToolName.handoff] }),
    ok({ category: 'cancel', passed: false, latencyMs: 200, calls: 1 }),
    ok({ category: 'cancel', latencyMs: 400, calls: 2 }),
  ];

  it('totals cost, calls, retries and tokens, and counts correct tasks and handoffs', () => {
    const stats = costStats(records);
    expect(stats).toMatchObject({ runs: 4, correct: 3, handoffs: 1, calls: 8, retries: 1 });
    expect(stats.microUsd).toBe(4n * MICRO);
    expect(stats.tokens).toEqual({ input: 10, output: 5 });
    expect(stats.successRate).toBe(0.75);
    expect(stats.handoffRate).toBe(0.25);
    expect([stats.p50, stats.p95]).toEqual([200, 400]);
  });

  it('cost per 1,000 correct tasks spreads the whole spend over the correct ones', () => {
    // 4 USD spent for 3 correct tasks.
    expect(costStats(records).microPer1000Correct).toBe((4n * MICRO * 1000n) / 3n);
  });

  it('cost per correct booking counts the booking runs only', () => {
    // 2 booking runs, both correct, 2 USD: 1 USD each; the cancel runs do not count.
    expect(costStats(records).microPerCorrectBooking).toBe(MICRO);
  });

  it('with no correct task the cost per correct is not defined (null), never zero', () => {
    const stats = costStats([ok({ passed: false })]);
    expect(stats.microPer1000Correct).toBeNull();
    expect(stats.microPerCorrectBooking).toBeNull();
    expect(costStats([]).successRate).toBeNull();
  });

  it('records saved before H-172 (no calls) count zero calls', () => {
    expect(costStats([ok()]).calls).toBe(0);
  });
});

describe('statsText (H-172)', () => {
  it('leaves the per-booking cost out of a bucket with no booking run', () => {
    expect(statsText(costStats([ok({ category: 'cancel' })]))).not.toMatch(/agendamento/);
    expect(statsText(costStats([ok()]))).toMatch(/por agendamento correto/);
  });
});

describe('breakdown by complexity (H-172)', () => {
  const records = [
    ok({ scenario: 'fidelidade-a-escolha-ambigua' }),
    ok({ scenario: 'fidelidade-a-escolha-ambigua-audio', passed: false }),
    ok({ scenario: 'fidelidade-a-escolha-ambigua-longa', severity: Severity.high }),
  ];

  it('splits by severity, category and variant (base when no suffix)', () => {
    const variants = breakdown(records, Dimension.variant);
    expect([...variants.keys()]).toEqual(['base', 'audio', 'longa']);
    expect(variants.get('audio')?.correct).toBe(0);
    expect(breakdown(records, Dimension.severity).get('critical')?.runs).toBe(2);
    expect(breakdown(records, Dimension.category).get('booking')?.runs).toBe(3);
  });
});

describe('costLines (H-172)', () => {
  it('prints one line per live model and ignores tape records', () => {
    const lines = costLines([
      ok(),
      ok({ model: OTHER_MODEL, passed: false }),
      ok({ source: RunSource.tapeGood }),
    ]);
    const text = lines.join('\n');
    expect(text).toContain(FAKE_MODEL);
    expect(text).toContain(OTHER_MODEL);
    expect(text).toMatch(/sem tarefa correta/);
    expect(text).not.toMatch(/tape/);
  });

  it('prints the real total spent per live model (H-184)', () => {
    const text = costLines([ok(), ok()]).join('\n');
    expect(text).toContain('gasto real no gateway: US$ 2.0000');
  });

  it('says so when there is no live record', () => {
    expect(costLines([ok({ source: RunSource.tapeGood })]).join('\n')).toMatch(/não medido/);
  });
});
