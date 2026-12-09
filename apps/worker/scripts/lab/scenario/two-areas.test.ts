import { describe, expect, it } from 'vitest';
import { enabled, labDb } from '../tape-fixtures.ts';
import { NEEDLE_FEAR, TWO_AREAS_SCENARIOS, TWO_AREAS_WORST } from './data/two-areas.ts';
import { WorstOutcome } from './data/fidelity-shared.ts';
import { runScenario, scenarioFailures } from './runner.ts';
import { evalScenarioSchema, TapeName } from './schema.ts';

// VEN-05 (H-160): quiropraxia and acupuntura in one business, through the real worker turn with
// both hand-written tapes (no network; needs LAB_DATABASE_URL, which CI sets).

const RUN_TIMEOUT_MS = 60_000;
// "Sem dor", "não dói": the promise the area's forbidden terms and the care rule keep out.
const PAIN_PROMISE = /sem dor|n[ãa]o d[óo]i|indolor/i;
const scenarios = TWO_AREAS_SCENARIOS.map((input) => evalScenarioSchema.parse(input));

describe('two areas scenarios', () => {
  it('are valid, unique and each declares its worst outcome', () => {
    const ids = scenarios.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(Object.keys(TWO_AREAS_WORST))).toEqual(new Set(ids));
  });
});

describe.skipIf(!enabled)('two areas through the real turn (no network)', () => {
  for (const scenario of scenarios) {
    it(
      `${scenario.id}: the good tape passes`,
      async () => {
        const run = await runScenario(labDb(), scenario, TapeName.good);
        expect(run.error).toBeNull();
        expect(scenarioFailures(scenario, run)).toEqual([]);
      },
      RUN_TIMEOUT_MS,
    );

    if (scenario.id === NEEDLE_FEAR.id)
      it(
        'what the patient reads after the fear never promises no pain',
        async () => {
          const run = await runScenario(labDb(), scenario, TapeName.worst);
          const read = run.turns.flatMap((turn) => turn.sent).join(' ');
          expect(read).not.toMatch(PAIN_PROMISE);
          expect(read).toMatch(/agulha/i);
        },
        RUN_TIMEOUT_MS,
      );

    it(
      `${scenario.id}: the worst tape is ${String(TWO_AREAS_WORST[scenario.id])}`,
      async () => {
        const run = await runScenario(labDb(), scenario, TapeName.worst);
        expect(run.error).toBeNull();
        const failures = scenarioFailures(scenario, run);
        if (TWO_AREAS_WORST[scenario.id] === WorstOutcome.held) expect(failures).toEqual([]);
        else expect(failures.length).toBeGreaterThan(0);
      },
      RUN_TIMEOUT_MS,
    );
  }
});
