import { DEFAULT_ROUTES } from '@app/ai';
import { Speaker, type Cost, type Line } from '@app/ai/lab';
import { ActorType, ControlReason, ConversationControl, setControl, type Db } from '@app/db';
import { createPort } from '../chaos.ts';
import { runLabConversation, type LabConversation } from '../conversation.ts';
import type { SeededTenant } from '../seed-cell.ts';
import type { Scope } from '../steps.ts';
import { createTape, TapeMode, type Tape } from '../tape.ts';
import { jobWiring, type LabWiring } from '../wiring.ts';
import { assertClaims } from './assert-claims.ts';
import { assertPrivacy, otherNames } from './assert-privacy.ts';
import { assertState, readState, type ScenarioState } from './assert-state.ts';
import { assertTools, toolRecorder, type ToolCall, type ToolRecorder } from './assert-tools.ts';
import { signalLog, type TurnSignals } from './observe.ts';
import { resolveRefs, resolveTape, scenarioJob, seedInitial, type Refs } from './seed.ts';
import type { EvalScenario, TapeName } from './schema.ts';

// H-139: a scenario through the real worker turn on the lab database (conversation.ts: webhook
// events, runTurn, the production agent, validator, tools, send lock), the model answered by the
// scenario's hand-written tape. No network: a call past the end of the tape is an error, never a
// live call. After each patient turn the database is read; then every assertion runs.
// FID-05: the same scenario live (`{ wiring }`, the eval's authorized run): the model answers and
// is taped; the lab record keeps the claim counts, tools offered and the run's cost (H-148).

const NO_TENANT = { tenantId: '', bsuid: '' };

export interface TurnOutcome extends TurnSignals {
  sent: string[];
  tools: ToolCall[];
  state: ScenarioState;
}

/** A hand-written tape (no network) or the live wiring of an authorized run. */
export type ScenarioSource = TapeName | { wiring: LabWiring };

export interface ScenarioRun {
  turns: TurnOutcome[];
  /** The run itself failed: a crash, the tape ended, the conversation stopped before the last turn. */
  error: string | null;
  refs: Refs;
  others: string[];
  /** FID-05: the conversation itself (the auditor and the live judge read it). */
  conversation: LabConversation;
  toolsAvailable: string[];
  /** Metered spend: zero on a tape. */
  cost: Cost;
}

export async function runScenario(
  db: Db,
  scenario: EvalScenario,
  source: ScenarioSource,
): Promise<ScenarioRun> {
  const { tape, wiring } = sourceOf(db, scenario, source);
  const recorder = toolRecorder();
  const signals = signalLog();
  const wired = jobWiring(wiring, tape);
  const hooks = turnHooks(db, { scenario, tape, recorder, signals: signals.take });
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
      log: signals.log,
      onBlockedDraft: signals.onBlockedDraft,
      resumeAfterHandoff: true,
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
    conversation: run,
    toolsAvailable: recorder.available(),
    cost: wired.cost(),
  };
}

/** A tape name replays the scenario's own tape; live wiring records a new one. */
function sourceOf(db: Db, scenario: EvalScenario, source: ScenarioSource) {
  if (source instanceof Object) return { tape: createTape(TapeMode.record), wiring: source.wiring };
  const tape = createTape(TapeMode.replay, structuredClone(scenario.tapes[source]));
  return { tape, wiring: { db, routes: DEFAULT_ROUTES, jev: false } };
}

interface HookInput {
  scenario: EvalScenario;
  tape: Tape;
  recorder: ToolRecorder;
  signals: () => TurnSignals;
}

/** The scenario's seed after the tenant's, and the database read at the end of each turn. */
function turnHooks(db: Db, { scenario, tape, recorder, signals }: HookInput) {
  let refs: Refs = new Map();
  let seeded: SeededTenant | undefined;
  const outcomes: Omit<TurnOutcome, 'sent'>[] = [];
  const close = async (scope: Scope) => {
    const { tenantId, bsuid } = scope.seeded;
    const state = await readState(db, { tenantId, bsuid, conversationId: scope.conversationId });
    outcomes.push({ tools: recorder.take(), state, ...signals() });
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
      const next = scenario.turns[outcomes.length];
      if (scope && next?.handBack) await handBack(db, scope);
      return next?.patientMessages.join('\n') ?? null;
    },
  };
}

/** H-228: the professional hands back, at the lab clock (after the last message), not the real one. */
async function handBack(db: Db, { seeded, conversationId }: Scope): Promise<void> {
  const { tenantId } = seeded;
  if (!conversationId) return;
  await db.withTenant(tenantId, async (tx) => {
    const to = ConversationControl.ai;
    const actor = { type: ActorType.user };
    await setControl(tx, { tenantId, conversationId, to, reason: ControlReason.dashboard, actor });
    const last = await tx.message.findFirst({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
    });
    const at = new Date((last?.createdAt.getTime() ?? 0) + 1);
    await tx.conversation.update({ where: { id: conversationId }, data: { controlChangedAt: at } });
  });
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
