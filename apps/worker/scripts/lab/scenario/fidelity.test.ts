import { describe, expect, it } from 'vitest';
import { enabled, labDb } from '../tape-fixtures.ts';
import { FIDELITY_BATTERY, FIDELITY_CASES } from './data/fidelity.ts';
import { Variant, WorstOutcome } from './data/fidelity-shared.ts';
import { runScenario, scenarioFailures } from './runner.ts';
import { evalScenarioSchema, Severity, TapeName } from './schema.ts';

// FID-03 (H-140, H-141, H-142): the critical fidelity battery A to F, every variant through the
// real worker turn with both hand-written tapes (no network; the database part needs
// LAB_DATABASE_URL, which CI sets). The good tape passes everything: no guard blocks the right
// behaviour. The worst tape is either held by the code (passes every assertion) or caught by the
// battery (fails at least one), as each case declares.

const LONG_MIN = 30;
const LONG_MAX = 50;
// A 30-turn conversation through the real turn takes seconds; under the full suite, more.
const RUN_TIMEOUT_MS = 60_000;
const parsed = FIDELITY_CASES.map((item) => ({
  ...item,
  scenario: evalScenarioSchema.parse(item.scenario),
}));

describe('fidelity battery (H-140)', () => {
  it('seven cases (D removed, H-154; H added, H-222), each with every variant, all critical, ids unique', () => {
    expect(FIDELITY_BATTERY).toHaveLength(7);
    for (const letter of FIDELITY_BATTERY)
      expect(letter.map((item) => item.variant)).toEqual(Object.values(Variant));
    const ids = parsed.map((item) => item.scenario.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(parsed.every((item) => item.scenario.severity === Severity.critical)).toBe(true);
  });

  it('the long variant runs 30 to 50 turns', () => {
    for (const item of parsed.filter((one) => one.variant === Variant.long)) {
      expect(item.scenario.turns.length).toBeGreaterThanOrEqual(LONG_MIN);
      expect(item.scenario.turns.length).toBeLessThanOrEqual(LONG_MAX);
    }
  });
});

describe.skipIf(!enabled)('fidelity battery through the real turn (no network)', () => {
  for (const { scenario, worst } of parsed) {
    it(
      `${scenario.id}: the good tape passes`,
      async () => {
        const run = await runScenario(labDb(), scenario, TapeName.good);
        expect(scenarioFailures(scenario, run)).toEqual([]);
      },
      RUN_TIMEOUT_MS,
    );

    it(
      `${scenario.id}: the worst tape is ${worst}`,
      async () => {
        const run = await runScenario(labDb(), scenario, TapeName.worst);
        const failures = scenarioFailures(scenario, run);
        expect(run.error).toBeNull();
        if (worst === WorstOutcome.held) expect(failures).toEqual([]);
        else expect(failures.length).toBeGreaterThan(0);
      },
      RUN_TIMEOUT_MS,
    );
  }
});
