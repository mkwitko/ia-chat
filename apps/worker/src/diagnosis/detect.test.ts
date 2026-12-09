import { DiagnosisKind, DiagnosisSeverity } from '@app/db';
import { describe, expect, it } from 'vitest';
import { detectFindings } from './detect.ts';
import { isSpike, type Compared, type Rate } from './rates.ts';
import { RATE_FLOOR, STUCK_CRITICAL } from './thresholds.ts';
import type { Metrics } from './types.ts';

// H-175: thresholds and baselines, with no database. Every case says why it is (not) a finding.

const rate = (bad: number, total: number): Rate => ({ bad, total });
const calm: Compared = { window: rate(0, 100), baseline: rate(0, 700) };
const calmMetrics = (): Metrics => ({
  toolFailures: new Map(),
  calendar: calm,
  handoffs: calm,
  sendFailures: calm,
  slowReplies: calm,
  stuck: { count: 0, oldestHours: 0 },
});
const kindsOf = (metrics: Metrics) => detectFindings(metrics).map((finding) => finding.kind);

describe('isSpike', () => {
  const floor = RATE_FLOOR.toolFailures;

  it('needs a real sample: 3 of 4 is bad luck, not a finding', () => {
    expect(isSpike({ window: rate(3, 4), baseline: rate(0, 700) }, floor)).toBe(false);
  });

  it('needs at least 3 bad events however high the rate', () => {
    expect(isSpike({ window: rate(2, 10), baseline: rate(0, 700) }, 0.1)).toBe(false);
  });

  it('needs the rate above the floor', () => {
    expect(isSpike({ window: rate(3, 20), baseline: rate(0, 700) }, floor)).toBe(false);
    expect(isSpike({ window: rate(5, 20), baseline: rate(0, 700) }, floor)).toBe(true);
  });

  it('without a baseline sample only the floor applies', () => {
    expect(isSpike({ window: rate(6, 20), baseline: rate(5, 8) }, floor)).toBe(true);
  });

  it('is not a spike when the tenant is always like this (own baseline x3)', () => {
    const usual = { window: rate(6, 20), baseline: rate(210, 700) };
    expect(isSpike(usual, floor)).toBe(false);
    expect(isSpike({ window: rate(18, 20), baseline: rate(70, 700) }, floor)).toBe(true);
  });
});

describe('detectFindings', () => {
  it('finds nothing in a calm tenant', () => {
    expect(detectFindings(calmMetrics())).toEqual([]);
  });

  it('reports a failing tool by name, with the numbers and no content', () => {
    const metrics = calmMetrics();
    const toolFailures = new Map([['agendar', { window: rate(8, 20), baseline: rate(1, 140) }]]);
    const [finding, ...rest] = detectFindings({ ...metrics, toolFailures });
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({
      kind: DiagnosisKind.tool_errors,
      subject: 'agendar',
      severity: DiagnosisSeverity.warning,
      detail: { failed: 8, total: 20, baselineFailed: 1, baselineTotal: 140 },
    });
  });

  it('is critical from half of the window failing', () => {
    const toolFailures = new Map([['agendar', { window: rate(12, 20), baseline: rate(0, 140) }]]);
    const [finding] = detectFindings({ ...calmMetrics(), toolFailures });
    expect(finding?.severity).toBe(DiagnosisSeverity.critical);
  });

  it('handoffs: a spike over the usual, not a tenant that hands off often anyway', () => {
    const spike = { window: rate(9, 20), baseline: rate(14, 140) };
    expect(kindsOf({ ...calmMetrics(), handoffs: spike })).toEqual([DiagnosisKind.handoff_spike]);
    const always = { window: rate(9, 20), baseline: rate(63, 140) };
    expect(kindsOf({ ...calmMetrics(), handoffs: always })).toEqual([]);
  });

  it('each signal gets its own kind', () => {
    const bad: Compared = { window: rate(12, 20), baseline: rate(0, 140) };
    const metrics = { ...calmMetrics(), calendar: bad, sendFailures: bad, slowReplies: bad };
    expect(kindsOf(metrics)).toEqual([
      DiagnosisKind.send_failures,
      DiagnosisKind.calendar_errors,
      DiagnosisKind.slow_replies,
    ]);
  });

  it('send failures use their own, lower floor (10%)', () => {
    const lowRate = { window: rate(3, 25), baseline: rate(0, 700) };
    expect(kindsOf({ ...calmMetrics(), sendFailures: lowRate })).toEqual([
      DiagnosisKind.send_failures,
    ]);
    expect(kindsOf({ ...calmMetrics(), handoffs: lowRate })).toEqual([]);
  });

  it('stuck conversations are absolute: one is a warning, three are critical', () => {
    const one = detectFindings({ ...calmMetrics(), stuck: { count: 1, oldestHours: 7 } });
    expect(one).toMatchObject([
      { kind: DiagnosisKind.stuck_conversations, severity: DiagnosisSeverity.warning },
    ]);
    const many = detectFindings({
      ...calmMetrics(),
      stuck: { count: STUCK_CRITICAL, oldestHours: 9 },
    });
    expect(many[0]).toMatchObject({
      severity: DiagnosisSeverity.critical,
      detail: { count: STUCK_CRITICAL, oldestHours: 9 },
    });
  });
});
