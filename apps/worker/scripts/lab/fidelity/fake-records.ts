import { RunSource, type FidelityRecord } from '../record.ts';
import { Severity } from '../scenario/schema.ts';
import { grade, Metric, type Grade } from './grade.ts';

// FID-05: fictitious fidelity records for the metric, gate and comparison tests.

export const FAKE_MODEL = 'openai/modelo-ficticio';
export const OTHER_MODEL = 'openai/outro-ficticio';
const RUNS = 3;
const NO_COST = 0n;

export interface FakeRecord {
  scenario?: string;
  severity?: Severity;
  source?: RunSource;
  passed?: boolean;
  expectedPass?: boolean;
  grades?: Grade[];
  model?: string;
  repeat?: number;
  k?: number;
  category?: string;
  /** H-172: metered spend, latency, calls and tools of the run. */
  microUsd?: bigint;
  latencyMs?: number;
  calls?: number;
  retries?: number;
  tokens?: { input: number; output: number };
  toolsCalled?: string[];
}

export function fakeRecord(input: FakeRecord = {}): FidelityRecord {
  const scenario = input.scenario ?? 'cenario-ficticio';
  const passed = input.passed ?? true;
  const repeat = input.repeat ?? 1;
  return {
    id: `${scenario}#${String(repeat)}`,
    scenario,
    severity: input.severity ?? Severity.critical,
    category: input.category ?? 'booking',
    source: input.source ?? RunSource.live,
    expectedPass: input.expectedPass ?? true,
    passed,
    failures: passed ? [] : ['turn 1: forbidden tool ran: agendar'],
    grades: input.grades ?? [grade(Metric.effect, passed), grade(Metric.invariant, true)],
    run: {
      model: input.model ?? FAKE_MODEL,
      promptVersion: 'p1',
      rulesVersion: 'r1',
      knowledgeVersion: 'k1',
      toolsAvailable: [],
      toolsCalled: input.toolsCalled ?? [],
      claims: {},
      finalState: null,
      latencyMs: input.latencyMs ?? 1,
      tokens: input.tokens ?? { input: 0, output: 0 },
      microUsd: String(input.microUsd ?? NO_COST),
      calls: input.calls,
      retries: input.retries,
      temperature: null,
      repeat,
      k: input.k ?? 1,
    },
  };
}

/** One scenario run k times, all passing unless `failing` names the runs that fail. */
export function fakeRuns(
  scenario: string,
  { k = RUNS, failing = [], ...rest }: FakeRecord & { failing?: number[] } = {},
): FidelityRecord[] {
  return Array.from({ length: k }, (_, index) =>
    fakeRecord({ ...rest, scenario, k, repeat: index + 1, passed: !failing.includes(index + 1) }),
  );
}
