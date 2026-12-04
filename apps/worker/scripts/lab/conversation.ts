import type { AiGateway } from '@app/ai';
import { EndReason, isOn, NOW, Speaker, type EvalCase, type Line } from '@app/ai/lab';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { ConversationControl, findPendingDraft, type Db } from '@app/db';
import { randomUUID } from 'node:crypto';
import { decideDraft, DraftAction } from '../../../api/src/conversations/outbound.ts';
import { createConversationAgent } from '../../src/agent/respond.ts';
import { runTurn, type TurnDeps } from '../../src/conversation/turn.ts';
import { applyInboundEvents } from '../../src/inbound/apply.ts';
import type { LabCell } from './cell.ts';
import { captureSender, fakeCalendar, labClock, type CapturedSend } from './fakes.ts';
import { seedCell, type SeededTenant } from './seed-cell.ts';

// H-85: one simulated conversation through the real worker turn. Each patient message enters
// like a webhook would leave it (applyInboundEvents: contact, message, turn_version), the turn
// runs with runTurn and the production agent, and an approve-mode draft is approved by the
// same function the panel calls. The clock moves a few minutes between patient messages.

const MINUTES_BETWEEN_MESSAGES = 3;
const LAB_USER = 'lab-professional';
const NO_LOG = () => undefined;
// H-83 as in production (worker wiring): Agenda and Pro offer enviar_link_agendamento.
const BOOKING_LINK = { webOrigin: 'https://lab.example', key: undefined };

export type PatientTurn = (patient: EvalCase, lines: readonly Line[]) => Promise<string | null>;

export interface LabJob {
  id: string;
  cell: LabCell;
  evalCase: EvalCase;
}

export interface ConversationDeps {
  db: Db;
  gateway: AiGateway;
  patient: PatientTurn;
  maxTurns: number;
  /** A reason to stop before the next turn (the spending ceiling), or null. */
  stop: () => string | null;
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
}

export async function runLabConversation(
  deps: ConversationDeps,
  job: LabJob,
): Promise<LabConversation> {
  const seeded = await seedCell(deps.db, job.cell, job.evalCase);
  const sends: CapturedSend[] = [];
  const clock = labClock(NOW);
  const turnDeps: TurnDeps = {
    respond: createConversationAgent({
      db: deps.db,
      gateway: deps.gateway,
      now: clock.now,
      log: NO_LOG,
      bookingLink: BOOKING_LINK,
      ...(isOn(job.cell.googleBusy) && { calendar: fakeCalendar() }),
    }),
    send: captureSender(sends),
    clock: clock.turn,
  };
  const run: LabConversation = {
    seeded,
    conversationId: null,
    lines: [],
    sends,
    endedBy: EndReason.error,
    error: null,
  };
  try {
    run.endedBy = await talk({ deps, job, run, turnDeps, advance: clock.advance });
  } catch (error) {
    run.error ??= { source: FailureSource.pipeline, message: errorText(error) };
  }
  return run;
}

interface Talk {
  deps: ConversationDeps;
  job: LabJob;
  run: LabConversation;
  turnDeps: TurnDeps;
  advance: (minutes: number) => void;
}

async function talk({ deps, job, run, turnDeps, advance }: Talk): Promise<EndReason> {
  const maxTurns = Math.max(deps.maxTurns, job.evalCase.minTurns ?? 0);
  let message: string | null = job.evalCase.opening.join('\n');
  for (let turn = 0; turn < maxTurns && message !== null; turn += 1) {
    stopIfOverBudget(deps, run);
    advance(MINUTES_BETWEEN_MESSAGES);
    await exchange(deps.db, { run, text: message, turnDeps });
    if (await handedOff(deps.db, run)) return EndReason.handoff;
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

/** The patient's message, the turn, and what the clinic sent back, on the transcript. */
async function exchange(db: Db, turn: OneTurn): Promise<void> {
  const { run, text } = turn;
  run.lines.push({ speaker: Speaker.patient, text });
  const before = run.sends.length;
  await oneTurn(db, turn);
  for (const sent of run.sends.slice(before))
    run.lines.push({ speaker: Speaker.clinic, text: sent.text });
}

async function patientTurn(deps: ConversationDeps, job: LabJob, run: LabConversation) {
  try {
    return await deps.patient(job.evalCase, run.lines);
  } catch (error) {
    run.error = { source: FailureSource.simulator, message: errorText(error) };
    throw error;
  }
}

interface OneTurn {
  run: LabConversation;
  text: string;
  turnDeps: TurnDeps;
}

async function oneTurn(db: Db, { run, text, turnDeps }: OneTurn): Promise<void> {
  const { tenantId, channelId, bsuid } = run.seeded;
  const events: InboundEvent[] = text.split('\n').map((part) => ({
    kind: InboundKind.message,
    providerMessageId: `wamid.lab.${randomUUID()}`,
    contact: { bsuid },
    at: new Date(),
    content: { type: ContentType.text, text: part },
  }));
  const { turns } = await db.withTenant(tenantId, (tx) =>
    applyInboundEvents(tx, { tenantId, channelId, events }),
  );
  const request = turns.at(-1);
  if (!request) return;
  run.conversationId = request.conversationId;
  const job = { tenantId, conversationId: request.conversationId, version: request.version };
  await runTurn(db, job, turnDeps);
  await approveDraft(db, { run, send: turnDeps.send });
}

/** Approve mode: the professional approves the draft unchanged, through the panel's function. */
async function approveDraft(
  db: Db,
  { run, send }: { run: LabConversation; send: TurnDeps['send'] },
): Promise<void> {
  const { conversationId } = run;
  if (!conversationId) return;
  const { tenantId } = run.seeded;
  await db.withTenant(tenantId, async (tx) => {
    const draft = await findPendingDraft(tx, conversationId);
    if (!draft) return;
    await decideDraft(tx, {
      who: { tenantId, userId: LAB_USER, conversationId },
      action: DraftAction.approve,
      turnId: draft.turnId,
      send,
    });
  });
}

async function handedOff(db: Db, run: LabConversation): Promise<boolean> {
  const { conversationId } = run;
  if (!conversationId) return false;
  const row = await db.withTenant(run.seeded.tenantId, (tx) =>
    tx.conversation.findUnique({ where: { id: conversationId }, select: { control: true } }),
  );
  return row?.control === ConversationControl.human;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
