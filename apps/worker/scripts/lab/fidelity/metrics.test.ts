import { describe, expect, it } from 'vitest';
import { Severity } from '../scenario/schema.ts';
import { fakeRecord } from './fake-records.ts';
import { grade, Grader, Metric } from './grade.ts';
import { metricLines, metricRows } from './metrics.ts';

// FID-05 (H-145): metrics apart per metric and severity, never one score; unmeasured shown.

describe('metricRows (H-145)', () => {
  const records = [
    fakeRecord({
      grades: [grade(Metric.effect, true), grade(Metric.claimSupport, false, { turn: 1 })],
    }),
    fakeRecord({ scenario: 'b', grades: [grade(Metric.effect, false)] }),
    fakeRecord({ scenario: 'c', severity: Severity.high, grades: [grade(Metric.effect, true)] }),
    fakeRecord({
      scenario: 'd',
      grades: [grade(Metric.quality, true, { grader: Grader.judge })],
    }),
  ];

  it('counts each metric per severity, apart', () => {
    const rows = metricRows(records);
    expect(rows).toContainEqual({
      metric: Metric.effect,
      severity: Severity.critical,
      passed: 1,
      failed: 1,
    });
    expect(rows).toContainEqual({
      metric: Metric.effect,
      severity: Severity.high,
      passed: 1,
      failed: 0,
    });
    expect(rows).toContainEqual({
      metric: Metric.claimSupport,
      severity: Severity.critical,
      passed: 0,
      failed: 1,
    });
  });

  it('never prints one overall score, and says which metrics were not measured', () => {
    const lines = metricLines(records).join('\n');
    expect(lines).toMatch(
      /Efeito certo no banco: critical 1\/2 \(50%, faixa \d+–\d+%\), high 1\/1/,
    );
    expect(lines).toMatch(/Abstenção correta: não medido/);
    expect(lines).not.toMatch(/nota|média|score/i);
  });
});
