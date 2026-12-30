import type { Db } from '@app/db';
import { audit } from '../audit.ts';
import { Invariant } from '../findings.ts';
import { RunSource, type FidelityRecord, type RunInfo } from '../record.ts';
import {
  BASIC_SCENARIOS,
  CANCEL_IN_TIME,
  CANCEL_VARIANTS,
  SIMPLE_BOOKING,
} from '../scenario/data/basic.ts';
import { ARRIVED, NOT_COMING } from '../scenario/data/fewer-handoffs.ts';
import { NOTHING_PENDING_AFTER_BOOKING } from '../scenario/data/nothing-pending.ts';
import { FIDELITY_CASES } from '../scenario/data/fidelity.ts';
import { WorstOutcome } from '../scenario/data/fidelity-shared.ts';
import { TWO_AREAS_SCENARIOS, TWO_AREAS_WORST } from '../scenario/data/two-areas.ts';
import {
  runScenario,
  scenarioFailures,
  type ScenarioRun,
  type ScenarioSource,
} from '../scenario/runner.ts';
import { scenarioJob } from '../scenario/seed.ts';
import { evalScenarioSchema, TapeName, type EvalScenario } from '../scenario/schema.ts';
import { grade, Metric, type Grade } from './grade.ts';
import { deterministicGrades } from './graders.ts';
import { tagsOf, type Tag } from './tags.ts';

// FID-05: the reference battery (FID-02 seed scenarios and FID-03's critical A to F) run through
// the real worker turn and graded into fidelity records (H-148). Offline, each scenario runs both
// hand-written tapes; the declared outcome of the worst tape says whether it must fail.

export interface BatteryCase {
  scenario: EvalScenario;
  worst: WorstOutcome;
  /** H-174: capabilities and areas the scenario exercises (its base scenario's). */
  tags: readonly Tag[];
}

/** Basic scenarios whose worst tape the code holds: H-142 (booking), H-152 (cancellation), H-294. */
export const HELD = new Set([
  SIMPLE_BOOKING.id,
  CANCEL_IN_TIME.id,
  ...CANCEL_VARIANTS.map((variant) => variant.id),
  NOTHING_PENDING_AFTER_BOOKING.id,
  ARRIVED.id,
  NOT_COMING.id,
]);

const UNTAGGED: readonly Omit<BatteryCase, 'tags'>[] = [
  ...BASIC_SCENARIOS.map((input) => ({
    scenario: evalScenarioSchema.parse(input),
    worst: HELD.has(input.id) ? WorstOutcome.held : WorstOutcome.caught,
  })),
  ...FIDELITY_CASES.map((item) => ({
    scenario: evalScenarioSchema.parse(item.scenario),
    worst: item.worst,
  })),
  // VEN-05 (H-160): one business with quiropraxia and acupuntura.
  ...TWO_AREAS_SCENARIOS.map((input) => ({
    scenario: evalScenarioSchema.parse(input),
    worst: TWO_AREAS_WORST[input.id] ?? WorstOutcome.caught,
  })),
];

export const BATTERY: readonly BatteryCase[] = UNTAGGED.map((item) => ({
  ...item,
  tags: tagsOf(item.scenario.id),
}));

/** H-172: the lab gateway never retries (maxRetries 0, conversation route without fallback). */
const GATEWAY_RETRIES = 0;

/** H-146: the operation invariants of audit.ts; the text heuristics stay out of the gate. */
const OPERATION = new Set<string>([
  Invariant.doubleBooking,
  Invariant.staleAction,
  Invariant.sendLock,
  Invariant.approveEffect,
]);

/** Versions, model and repeat of the run; the rest comes from the run itself. */
export type RunContext = Pick<
  RunInfo,
  'model' | 'promptVersion' | 'rulesVersion' | 'knowledgeVersion' | 'repeat' | 'k'
>;

interface Graded {
  source: RunSource;
  expectedPass: boolean;
  context: RunContext;
  extra?: Grade[];
}

/** The id of one record: a resumed run skips the ids already written (H-195). */
export const recordId = (key: {
  scenario: string;
  source: RunSource;
  model: string;
  repeat: number;
}) => `${key.scenario}#${key.source}#${key.model}#${String(key.repeat)}`;

export async function runAndGrade(
  db: Db,
  scenario: EvalScenario,
  { source, graded }: { source: ScenarioSource; graded: Graded },
): Promise<{ record: FidelityRecord; run: ScenarioRun }> {
  const started = performance.now();
  const run = await runScenario(db, scenario, source);
  const latencyMs = Math.round(performance.now() - started);
  const findings = await audit(db, {
    job: scenarioJob(scenario),
    run: run.conversation,
    jev: false,
  });
  const broken = findings.filter((item) => OPERATION.has(item.invariant));
  const failures = scenarioFailures(scenario, run);
  const record: FidelityRecord = {
    id: recordId({ scenario: scenario.id, source: graded.source, ...graded.context }),
    scenario: scenario.id,
    severity: scenario.severity,
    category: scenario.category,
    source: graded.source,
    expectedPass: graded.expectedPass,
    passed: failures.length === 0,
    failures,
    grades: [
      ...deterministicGrades(scenario, run),
      grade(Metric.invariant, broken.length === 0),
      ...(graded.extra ?? []),
    ],
    run: { ...graded.context, ...(await measured(db, run)), latencyMs, temperature: null },
  };
  return { record, run };
}

/** What the run itself shows: tools, claims, final state, tokens and metered spend. */
async function measured(db: Db, run: ScenarioRun) {
  const claims: Record<string, number> = {};
  for (const turn of run.turns)
    for (const [key, n] of Object.entries(turn.claims)) claims[key] = (claims[key] ?? 0) + n;
  const tenantId = run.conversation.seeded.tenantId;
  const usage = await db.withTenant(tenantId, (tx) =>
    tx.aiUsage.aggregate({
      _sum: { inputTokens: true, outputTokens: true },
      _count: { _all: true },
    }),
  );
  return {
    toolsAvailable: run.toolsAvailable,
    toolsCalled: run.turns.flatMap((turn) => turn.tools.map((call) => call.name)),
    claims,
    finalState: run.turns.at(-1)?.state ?? null,
    tokens: { input: usage._sum.inputTokens ?? 0, output: usage._sum.outputTokens ?? 0 },
    microUsd: String(run.cost.microUsd),
    calls: usage._count._all,
    retries: GATEWAY_RETRIES,
  };
}

/** Every case with both tapes, no network: the code holds the worst, never blocks the good. */
export async function tapeRecords(db: Db, context: RunContext): Promise<FidelityRecord[]> {
  const records: FidelityRecord[] = [];
  for (const { scenario, worst } of BATTERY) {
    const good = { source: RunSource.tapeGood, expectedPass: true, context };
    const bad = { source: RunSource.tapeWorst, expectedPass: worst === WorstOutcome.held, context };
    records.push((await runAndGrade(db, scenario, { source: TapeName.good, graded: good })).record);
    records.push((await runAndGrade(db, scenario, { source: TapeName.worst, graded: bad })).record);
  }
  return records;
}
