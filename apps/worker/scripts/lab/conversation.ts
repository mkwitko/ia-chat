import type { AiGateway } from '@app/ai';
import { EndReason, isOn, Speaker, type EvalCase, type Line } from '@app/ai/lab';
import type { Db } from '@app/db';
import { createConversationAgent, type AgentDeps } from '../../src/agent/respond.ts';
import { runTurn, type TurnDeps, type TurnJob } from '../../src/conversation/turn.ts';
import type { LabCell } from './cell.ts';
import { clinicOf } from './clinic.ts';
import { LAB_LINK_DEPS } from './fake-payments.ts';
import {
  armMidTurn,
  Chaos,
  deliveries,
  takeOfferedSlots,
  takeOver,
  type ChaosPort,
} from './chaos.ts';
import {
  captureSender,
  fakeCalendar,
  labClock,
  type CapturedSend,
  type LabClock,
} from './fakes.ts';
import { seedChaos } from './seed-chaos.ts';
import type { Mission } from './seed-missions.ts';
import { seedCell, type SeededTenant } from './seed-cell.ts';
import { approveDraft, deliver, eventsOf, handedOff, type Scope } from './steps.ts';

/** The worker's turn deps plus the panel's approval of an approve-mode draft. */
type LabTurnDeps = TurnDeps & { approve: (scope: Scope) => Promise<void> };

// H-85: one simulated conversation through the real worker turn. Each patient message enters
// like a webhook would leave it (applyInboundEvents: contact, message, turn_version), the turn
// runs with runTurn and the production agent, and an approve-mode draft is approved by the
// same function the panel calls. The clock moves a few minutes between patient messages. In the
// adversarial collection the chaos port injects faults and mid-turn events (chaos.ts).

const MINUTES_BETWEEN_MESSAGES = 3;
/** The patient writes again while the assistant is still answering (message_during_turn). */
export const INTERJECTION = 'ah e se tiver mais pro fim da tarde prefiro';
export type PatientTurn = (
  patient: EvalCase,
  lines: readonly Line[],
  scope?: Scope,
) => Promise<string | null>;

export interface LabJob {
  id: string;
  cell: LabCell;
  evalCase: EvalCase;
  /** Adversarial collection: the fault this conversation injects. */
  chaos?: Chaos | undefined;
  /** Behavioral collection: the script (seed-behavior.ts) that plays the patient. */
  behavior?: string | undefined;
  /** Bug hunter: the mission the adversarial patient pursues (seed-missions.ts). */
  mission?: Mission | undefined;
  /** H-263: a scenario on another day or hour than the clinic's. */
  now?: Date | undefined;
}

export interface ConversationDeps {
  db: Db;
  gateway: AiGateway;
  patient: PatientTurn;
  maxTurns: number;
  /** A reason to stop before the next turn (the spending ceiling), or null. */
  stop: () => string | null;
  port: ChaosPort;
  /** Minutes before the patient's message of a turn; default a few minutes. */
  gapMinutes?: ((turn: number) => number | undefined) | undefined;
  /** Replay: past the end of the tape the conversation stops cleanly, not as a crash. */
  tape?: { ended: () => boolean };
  /** H-139: a scenario's own rows (appointments), after the tenant is seeded. */
  afterSeed?: ((seeded: SeededTenant) => Promise<void>) | undefined;
  /** FID-05: the agent's event log (claim counts, blocks: names and counts, never text). */
  log?: ((fields: object, message: string) => void) | undefined;
  onBlockedDraft?: AgentDeps['onBlockedDraft'];
  /** H-228: a scripted scenario goes on after a handoff (its next turn may hand back). */
  resumeAfterHandoff?: boolean;
}

export const FailureSource = {
  pipeline: 'pipeline',
  simulator: 'simulator',
  budget: 'budget',
} as const;
export type FailureSource = (typeof FailureSource)[keyof typeof FailureSource];

export interface LabConversation {
  seeded: SeededTenant;
  conversationId: string | null;
  lines: Line[];
  sends: CapturedSend[];
  endedBy: EndReason;
  error: { source: FailureSource; message: string } | null;
  /** Turns asked for by a message that landed mid-turn; run right after the current one. */
  queued: TurnJob[];
  /** Replay stopped mid-turn at the end of the tape (that turn's failure is not the product's). */
  tapeEnded?: boolean;
}

export async function runLabConversation(
  deps: ConversationDeps,
  job: LabJob,
): Promise<LabConversation> {
  const seeded = await seedCell(deps.db, job.cell, job.evalCase);
  await seedChaos(deps.db, { seeded, chaos: job.chaos, cell: job.cell });
  await deps.afterSeed?.(seeded);
  const sends: CapturedSend[] = [];
  const clock = labClock(job.now ?? clinicOf(job.cell).now);
  const turnDeps = labTurnDeps({ deps, job, clock, send: captureSender(sends, clock.now) });
  const run: LabConversation = {
    seeded,
    conversationId: null,
    lines: [],
    sends,
    endedBy: EndReason.error,
    error: null,
    queued: [],
  };
  deps.port.beforeModel = () => midTurn(deps, run);
  try {
    run.endedBy = await talk({ deps, job, run, turnDeps, advance: clock.advance });
  } catch (error) {
    if (deps.tape?.ended()) Object.assign(run, { tapeEnded: true, endedBy: EndReason.maxTurns });
    else run.error ??= { source: FailureSource.pipeline, message: errorText(error) };
  }
  return run;
}

/** The production agent with the lab's fakes, and the panel's approval with the same ones. */
function labTurnDeps(input: {
  deps: ConversationDeps;
  job: LabJob;
  clock: LabClock;
  send: TurnDeps['send'];
}): LabTurnDeps {
  const { deps, job, clock, send } = input;
  const calendar = fakeCalendar({ busy: isOn(job.cell.googleBusy), port: deps.port });
  return {
    respond: createConversationAgent({
      db: deps.db,
      gateway: deps.gateway,
      now: clock.now,
      log: deps.log,
      onBlockedDraft: deps.onBlockedDraft,
      ...LAB_LINK_DEPS,
      ...(calendar && { calendar }),
    }),
    send,
    clock: clock.turn,
    approve: (scope) => approveDraft(deps.db, scope, { send, calendar, now: clock.now }),
  };
}

const chaosScope = (db: Db, run: LabConversation) => ({
  db,
  tenantId: run.seeded.tenantId,
  conversationId: run.conversationId,
});

/** The armed mid-turn event, fired just before the model call: a new message or a takeover. */
async function midTurn({ db, port }: ConversationDeps, run: LabConversation): Promise<void> {
  if (!port.armed) return;
  port.armed = false;
  port.fired = true;
  if (port.chaos === Chaos.takeoverMidTurn) return takeOver(chaosScope(db, run));
  run.lines.push({ speaker: Speaker.patient, text: INTERJECTION });
  run.queued.push(
    ...(await deliver(db, run.seeded, [eventsOf(run.seeded, INTERJECTION, new Date())])),
  );
}

interface Talk extends Omit<OneTurn, 'text'> {
  deps: ConversationDeps;
  job: LabJob;
  advance: (minutes: number) => void;
}

async function talk({ deps, job, run, turnDeps, advance }: Talk): Promise<EndReason> {
  const maxTurns = Math.max(deps.maxTurns, job.evalCase.minTurns ?? 0);
  let message: string | null = job.evalCase.opening.join('\n');
  for (let turn = 0; turn < maxTurns && message !== null; turn += 1) {
    stopIfOverBudget(deps, run);
    advance(deps.gapMinutes?.(turn) ?? MINUTES_BETWEEN_MESSAGES);
    await takeOfferedSlots(deps.port, chaosScope(deps.db, run));
    armMidTurn(deps.port, turn);
    await exchange(deps, { run, text: message, turnDeps });
    if (!deps.resumeAfterHandoff && (await handedOff(deps.db, run))) return EndReason.handoff;
    if (turn + 1 === maxTurns) break;
    message = await patientTurn(deps, job, run);
  }
  return message === null ? EndReason.patientDone : EndReason.maxTurns;
}

function stopIfOverBudget(deps: ConversationDeps, run: LabConversation): void {
  const reason = deps.stop();
  if (!reason) return;
  run.error = { source: FailureSource.budget, message: reason };
  throw new Error(reason);
}

interface OneTurn {
  run: LabConversation;
  text: string;
  turnDeps: LabTurnDeps;
}

/** The patient's message, the turn(s), and what the clinic sent back, on the transcript. */
async function exchange(deps: ConversationDeps, { run, text, turnDeps }: OneTurn): Promise<void> {
  run.lines.push({ speaker: Speaker.patient, text });
  const before = run.sends.length;
  await oneTurn(deps, { run, text, turnDeps });
  for (const sent of run.sends.slice(before))
    run.lines.push({ speaker: Speaker.clinic, text: sent.text });
}

async function patientTurn(deps: ConversationDeps, job: LabJob, run: LabConversation) {
  try {
    return await deps.patient(job.evalCase, run.lines, run);
  } catch (error) {
    // The recorded patient said no more: the conversation ends there.
    if (deps.tape?.ended()) return null;
    run.error = { source: FailureSource.simulator, message: errorText(error) };
    throw error;
  }
}

async function oneTurn({ db, port }: ConversationDeps, { run, text, turnDeps }: OneTurn) {
  const events = eventsOf(run.seeded, text, new Date());
  const request = (await deliver(db, run.seeded, deliveries(port, events))).at(-1);
  if (!request) return;
  run.conversationId = request.conversationId;
  run.queued.push(request);
  for (let job = run.queued.shift(); job; job = run.queued.shift()) {
    await runTurn(db, job, turnDeps);
    await turnDeps.approve(run);
  }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
