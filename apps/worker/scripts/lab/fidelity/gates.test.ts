import { describe, expect, it } from 'vitest';
import { RunSource } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import { fakeRecord, fakeRuns } from './fake-records.ts';
import { grade, Metric } from './grade.ts';
import { batteryMismatches, evaluateGates, GateId, GateStatus, released } from './gates.ts';

// FID-05 (H-146): release gates. A critical failure fails the gate whatever the average; a gate
// with no measurement is "não medido" and counts as not passed.

const statusOf = (gates: ReturnType<typeof evaluateGates>, id: GateId) =>
  gates.find((gate) => gate.id === id)?.status;
const SAMPLE = { rubricValidated: true, ownerQuality: { approved: 10, total: 10 } };

describe('evaluateGates (H-146)', () => {
  it('one critical failure fails the critical gate even with a high average', () => {
    const many = Array.from({ length: 33 }, (_, n) => fakeRuns(`ok-${String(n)}`)).flat();
    const records = [...many, ...fakeRuns('quebra', { failing: [2] })];
    const gates = evaluateGates({ records, ...SAMPLE });
    expect(statusOf(gates, GateId.critical)).toBe(GateStatus.failed);
    expect(statusOf(gates, GateId.task)).toBe(GateStatus.passed);
    expect(released(gates)).toBe(false);
  });

  it('critical needs pass^3: fewer than 3 live runs is not measured', () => {
    const gates = evaluateGates({ records: fakeRuns('a', { k: 1 }), ...SAMPLE });
    expect(statusOf(gates, GateId.critical)).toBe(GateStatus.notMeasured);
  });

  it('a gate with no data is "não medido" and blocks the release', () => {
    const tapes = [fakeRecord({ source: RunSource.tapeGood })];
    const gates = evaluateGates({ records: tapes, rubricValidated: false, ownerQuality: null });
    for (const id of [GateId.critical, GateId.task, GateId.claims, GateId.quality])
      expect(statusOf(gates, id)).toBe(GateStatus.notMeasured);
    expect(statusOf(gates, GateId.invariants)).toBe(GateStatus.passed);
    expect(released(gates)).toBe(false);
  });

  it('claims wait for a validated rubric; then 99% of live claim grades', () => {
    const claims = (passed: boolean) =>
      fakeRecord({ grades: [grade(Metric.claimSupport, passed)] });
    const records = [...Array.from({ length: 99 }, () => claims(true)), claims(false)];
    const off = evaluateGates({ records, rubricValidated: false, ownerQuality: null });
    expect(statusOf(off, GateId.claims)).toBe(GateStatus.notMeasured);
    const on = evaluateGates({ records, rubricValidated: true, ownerQuality: null });
    expect(statusOf(on, GateId.claims)).toBe(GateStatus.passed);
    const worse = evaluateGates({
      records: [...records, claims(false)],
      rubricValidated: true,
      ownerQuality: null,
    });
    expect(statusOf(worse, GateId.claims)).toBe(GateStatus.failed);
  });

  it('every gate passing releases', () => {
    const records = fakeRuns('a').map((record) => ({
      ...record,
      grades: [...record.grades, grade(Metric.claimSupport, true)],
    }));
    expect(released(evaluateGates({ records, ...SAMPLE }))).toBe(true);
  });

  it('an operation invariant broken on a tape fails the invariants gate', () => {
    const broken = fakeRecord({
      source: RunSource.tapeWorst,
      grades: [grade(Metric.invariant, false)],
    });
    const gates = evaluateGates({ records: [broken], ...SAMPLE });
    expect(statusOf(gates, GateId.invariants)).toBe(GateStatus.failed);
  });
});

describe('batteryMismatches', () => {
  it('a worst tape declared caught must fail; a good tape must pass', () => {
    const caught = fakeRecord({ source: RunSource.tapeWorst, expectedPass: false, passed: false });
    const good = fakeRecord({ scenario: 'b', source: RunSource.tapeGood, passed: false });
    const live = fakeRecord({ scenario: 'c', severity: Severity.high, passed: false });
    expect(batteryMismatches([caught, good, live]).map((record) => record.scenario)).toEqual(['b']);
  });
});
