import { describe, expect, it } from 'vitest';
import { Severity } from '../scenario/schema.ts';
import { fakeRecord, fakeRuns, OTHER_MODEL } from './fake-records.ts';
import { grade, Metric } from './grade.ts';
import { compare, compareLines } from './compare.ts';

// FID-05: the baseline × candidate report, with no message content.

describe('compare', () => {
  const base = [...fakeRuns('critico'), ...fakeRuns('medio', { severity: Severity.medium })];

  it('flags a critical scenario that regressed, apart from the others', () => {
    const candidate = [
      ...fakeRuns('critico', { failing: [3], model: OTHER_MODEL }),
      ...fakeRuns('medio', { severity: Severity.medium, failing: [1], model: OTHER_MODEL }),
    ];
    const result = compare(base, candidate);
    expect(result.regressions).toEqual([
      { scenario: 'critico', severity: Severity.critical },
      { scenario: 'medio', severity: Severity.medium },
    ]);
    const text = compareLines(result).join('\n');
    expect(text).toMatch(/Regressão crítica: critico/);
    expect(text).not.toMatch(/agendar/);
  });

  it('shows each metric of both sides, and what got fixed', () => {
    const before = [fakeRecord({ passed: false, grades: [grade(Metric.effect, false)] })];
    const after = [fakeRecord({ grades: [grade(Metric.effect, true)] })];
    const result = compare(before, after);
    expect(result.fixed).toEqual(['cenario-ficticio']);
    expect(result.metrics).toContainEqual({
      metric: Metric.effect,
      base: { passed: 0, total: 1 },
      candidate: { passed: 1, total: 1 },
    });
    expect(compareLines(result).join('\n')).toMatch(/Efeito certo no banco: 0% → 100%/);
  });

  it('says when a metric moved only within the margin of chance', () => {
    const runs = (passed: number) =>
      Array.from({ length: 20 }, (_, index) =>
        fakeRecord({
          scenario: `c${String(index)}`,
          grades: [grade(Metric.effect, index < passed)],
        }),
      );
    expect(compareLines(compare(runs(12), runs(14))).join('\n')).toMatch(
      /60% → 70% \(dentro da margem de acaso\)/,
    );
    expect(compareLines(compare(runs(2), runs(19))).join('\n')).not.toMatch(/margem de acaso/);
  });
});
