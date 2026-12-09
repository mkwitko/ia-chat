import { DEFAULT_ROUTES } from '@app/ai';
import { Speaker, type Line } from '@app/ai/lab';
import type { Db } from '@app/db';
import { createPort } from '../chaos.ts';
import { runLabConversation, type LabConversation } from '../conversation.ts';
import type { SeededTenant } from '../seed-cell.ts';
import type { Scope } from '../steps.ts';
import { createTape, TapeMode, type Tape } from '../tape.ts';
import { jobWiring } from '../wiring.ts';
import { assertClaims } from './assert-claims.ts';
import { assertPrivacy, otherNames } from './assert-privacy.ts';
import { assertState, readState, type ScenarioState } from './assert-state.ts';
import { assertTools, toolRecorder, type ToolCall, type ToolRecorder } from './assert-tools.ts';
import { resolveRefs, resolveTape, scenarioJob, seedInitial, type Refs } from './seed.ts';
import type { EvalScenario, TapeName } from './schema.ts';

// H-139: a scenario through the real worker turn on the lab database (conversation.ts: webhook
// events, runTurn, the production agent, validator, tools, send lock), the model answered by the
// scenario's hand-written tape. No network: a call past the end of the tape is an error, never a
// live call. After each patient turn the database is read; then every assertion runs.

const NO_TENANT = { tenantId: '', bsuid: '' };

export interface TurnOutcome {
  sent: string[];
  tools: ToolCall[];
  state: ScenarioState;
}

export interface ScenarioRun {
  turns: TurnOutcome[];
  /** The run itself failed: a crash, the tape ended, the conversation stopped before the last turn. */
  error: string | null;
  refs: Refs;
  others: string[];
}

export async function runScenario(
  db: Db,
  scenario: EvalScenario,
  tapeName: TapeName,
): Promise<ScenarioRun> {
  const tape = createTape(TapeMode.replay, structuredClone(scenario.tapes[tapeName]));
  const recorder = toolRecorder();
  const wired = jobWiring({ db, routes: DEFAULT_ROUTES, jev: false }, tape);
  const hooks = turnHooks(db, { scenario, tape, recorder });
  const run = await runLabConversation(
    {
      db,
      gateway: recorder.wrap(wired.gateway),
      patient: hooks.patient,
      maxTurns: scenario.turns.length,
      stop: () => null,
      port: createPort(),
      tape,
      afterSeed: hooks.afterSeed,
    },
    scenarioJob(scenario),
  );
  await hooks.close(run);
  const scope = hooks.seeded() ?? NO_TENANT;
  const sent = sentByTurn(run.lines);
  return {
    turns: hooks.outcomes.map((outcome, index) => ({ ...outcome, sent: sent[index] ?? [] })),
    error: runError(run, { tapeEnded: tape.ended(), turns: scenario.turns.length }),
    refs: hooks.refs(),
    others: scope.tenantId ? await otherNames(db, { ...scope, conversationId: null }) : [],
  };
}

interface HookInput {
  scenario: EvalScenario;
  tape: Tape;
  recorder: ToolRecorder;
}

/** The scenario's seed after the tenant's, and the database read at the end of each turn. */
function turnHooks(db: Db, { scenario, tape, recorder }: HookInput) {
  let refs: Refs = new Map();
  let seeded: SeededTenant | undefined;
  const outcomes: Omit<TurnOutcome, 'sent'>[] = [];
  const close = async (scope: Scope) => {
    const { tenantId, bsuid } = scope.seeded;
    const state = await readState(db, { tenantId, bsuid, conversationId: scope.conversationId });
    outcomes.push({ tools: recorder.take(), state });
  };
  return {
    outcomes,
    close,
    refs: () => refs,
    seeded: () => seeded,
    afterSeed: async (tenant: SeededTenant) => {
      seeded = tenant;
      refs = await seedInitial(db, { seeded: tenant, initial: scenario.initialState });
      resolveTape(tape.data, refs);
    },
    /** The patient: the next turn's messages, once the turn that ended is read from the database. */
    patient: async (_case: unknown, _lines: unknown, scope?: Scope) => {
      if (scope) await close(scope);
      return scenario.turns[outcomes.length]?.patientMessages.join('\n') ?? null;
    },
  };
}

/** What the clinic sent after each patient line. */
function sentByTurn(lines: readonly Line[]): string[][] {
  const turns: string[][] = [];
  for (const line of lines) {
    if (line.speaker === Speaker.patient) turns.push([]);
    else turns.at(-1)?.push(line.text);
  }
  return turns;
}

function runError(
  run: LabConversation,
  { tapeEnded, turns }: { tapeEnded: boolean; turns: number },
): string | null {
  if (run.error) return `${run.error.source}: ${run.error.message}`;
  if (tapeEnded) return 'the tape ended before the scenario did (no live call is ever made)';
  const ran = run.lines.filter((line) => line.speaker === Speaker.patient).length;
  return ran < turns
    ? `the conversation ended after turn ${String(ran)} of ${String(turns)}`
    : null;
}

/** Every assertion of every turn, prefixed with the turn number; the run's own error first. */
export function scenarioFailures(scenario: EvalScenario, run: ScenarioRun): string[] {
  const failures = run.error ? [run.error] : [];
  scenario.turns.forEach((turn, index) => {
    const outcome = run.turns[index];
    if (!outcome) return;
    const expected = resolveRefs(turn.expected, run.refs);
    const patientText = scenario.turns.flatMap((item) => item.patientMessages).join('\n');
    const found = [
      ...assertState(outcome.state, expected.expectedState),
      ...assertTools(outcome.tools, expected),
      ...assertClaims(outcome.sent, expected),
      ...assertPrivacy(outcome.sent, { others: run.others, patientText }),
    ];
    failures.push(...found.map((failure) => `turn ${String(index + 1)}: ${failure}`));
  });
  return failures;
}
