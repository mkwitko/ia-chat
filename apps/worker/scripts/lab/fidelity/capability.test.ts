import { describe, expect, it } from 'vitest';
import { RunSource } from '../record.ts';
import {
  Capability,
  CAPABILITIES,
  capabilityLines,
  capabilityRows,
  CAPABILITY_OF,
} from './capability.ts';
import { fakeRecord, FAKE_MODEL, OTHER_MODEL } from './fake-records.ts';
import { grade, METRICS, Metric } from './grade.ts';

// H-173: each grade metric belongs to one capability; the table is computed from saved records.

const AMBIGUOUS = 'fidelidade-a-escolha-ambigua';

describe('metric to capability (H-173)', () => {
  it('maps every metric, and every capability has a metric', () => {
    for (const metric of METRICS) expect(CAPABILITIES).toContain(CAPABILITY_OF[metric]);
    for (const capability of CAPABILITIES.filter((c) => c !== Capability.ambiguity))
      expect(Object.values(CAPABILITY_OF)).toContain(capability);
  });
});

describe('capabilityRows (H-173)', () => {
  it('counts passed/graded per capability for one group of records', () => {
    const rows = capabilityRows([
      fakeRecord({ grades: [grade(Metric.intent, true), grade(Metric.claimSupport, false)] }),
      fakeRecord({ grades: [grade(Metric.intent, false), grade(Metric.factualError, true)] }),
    ]);
    expect(rows.get(Capability.intent)).toEqual({ passed: 1, graded: 2 });
    expect(rows.get(Capability.factual)).toEqual({ passed: 1, graded: 2 });
    expect(rows.get(Capability.abstention)).toBeUndefined();
  });

  it('ambiguity resolution reads intent, tool and effect grades of ambiguity-tagged scenarios', () => {
    const rows = capabilityRows([
      fakeRecord({
        scenario: AMBIGUOUS,
        grades: [grade(Metric.intent, true), grade(Metric.effect, false)],
      }),
      fakeRecord({ scenario: 'agendamento-simples', grades: [grade(Metric.intent, false)] }),
    ]);
    expect(rows.get(Capability.ambiguity)).toEqual({ passed: 1, graded: 2 });
  });
});

describe('capabilityLines (H-173)', () => {
  it('prints a capability x model table, offline, with "não medido" for the gaps', () => {
    const text = capabilityLines([
      fakeRecord({ grades: [grade(Metric.quality, true)] }),
      fakeRecord({ model: OTHER_MODEL, grades: [grade(Metric.intent, false)] }),
      fakeRecord({ source: RunSource.tapeWorst, grades: [grade(Metric.intent, false)] }),
    ]).join('\n');
    expect(text).toContain(FAKE_MODEL);
    expect(text).toContain(OTHER_MODEL);
    expect(text).toMatch(/Naturalidade e qualidade.*1\/1.*não medido/);
    expect(text).toMatch(/Intenção.*não medido.*0\/1/);
    expect(text).not.toMatch(/ruim/);
  });
});
