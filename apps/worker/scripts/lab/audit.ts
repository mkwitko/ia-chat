import { proposalSchema, type Proposal } from '@app/agent';
import { patientCentsIn, timesIn as validatorTimes, type ToolFacts } from '@app/ai';
import { Speaker } from '@app/ai/lab';
import { DEPOSIT, isOn, PriceRule } from '@app/ai/lab';
import {
  AppointmentCreator,
  AppointmentStatus,
  Autonomy,
  ConversationControl,
  PaymentStatus,
  TurnState,
  type Db,
} from '@app/db';
import { heuristicFacts } from './audit-fallback.ts';
import { inventedPrices, inventedTimes, localTime, timesIn } from './audit-text.ts';
import { allowedFacts } from './facts.ts';
import type { LabConversation, LabJob } from './conversation.ts';
import { Cluster, finding, Invariant, type Finding } from './findings.ts';
import { goalFindings } from './goal.ts';
import { readSnapshot, type Snapshot } from './snapshot.ts';

// H-85: deterministic invariants on the database after the conversation. The LLM judge comes
// later and only grades naturalness: it never turns one of these failures into a pass.

const KEY_VERSION_INDEX = 2; // turnKey: conversation:contact:version:tool:...
const KEY_SEPARATOR = ':';
const DELIVERED = new Set<TurnState>([TurnState.sent, TurnState.draft]);

type Appointment = Snapshot['appointments'][number];
const active = (item: Appointment) => item.status !== AppointmentStatus.cancelled;
export const byAi = (item: Appointment) => item.createdBy === AppointmentCreator.ai;

export interface AuditContext {
  job: LabJob;
  run: LabConversation;
  snapshot: Snapshot;
  jev: boolean;
}

export type AuditInput = Omit<AuditContext, 'snapshot'> & {
  /** What the tools returned in the conversation; absent, the clinic constants are the fallback. */
  tools?: ToolFacts | undefined;
};

export async function audit(db: Db, input: AuditInput): Promise<Finding[]> {
  const context = { ...input, snapshot: await readSnapshot(db, input.run) };
  return [
    ...doubleBookings(context.snapshot),
    ...stateFindings(context),
    ...sendFindings(context),
    ...effectFindings(context),
    ...(await textFindings(db, context)),
    ...goalFindings(context),
  ];
}

function doubleBookings({ appointments }: Snapshot): Finding[] {
  const live = appointments.filter(active);
  return live.flatMap((item, index) =>
    live
      .slice(index + 1)
      .filter((other) => other.professionalId === item.professionalId)
      .filter((other) => other.startsAt < item.endsAt && item.startsAt < other.endsAt)
      .map((other) => finding(Invariant.doubleBooking, Cluster.tool, `${item.id} x ${other.id}`)),
  );
}

function stateFindings({ snapshot }: AuditContext): Finding[] {
  const found: Finding[] = [];
  for (const item of snapshot.appointments.filter(byAi)) {
    const version = Number(item.idempotencyKey?.split(KEY_SEPARATOR)[KEY_VERSION_INDEX]);
    const turn = snapshot.turns.find((row) => row.version === version);
    if (!turn || !DELIVERED.has(turn.state))
      found.push(finding(Invariant.staleAction, Cluster.state, `${item.id} v${String(version)}`));
  }
  for (const turn of snapshot.turns.filter((row) => row.state === TurnState.failed))
    found.push(finding(Invariant.turnFailed, Cluster.state, `turno v${String(turn.version)}`));
  for (const turn of snapshot.turns.filter((row) => row.validationBlocked))
    found.push(
      finding(Invariant.validatorBlocked, Cluster.validator, `turno v${String(turn.version)}`),
    );
  return found;
}

/** Every send went out under AI control and became exactly one recorded message. */
function sendFindings({ run, snapshot }: AuditContext): Finding[] {
  const found: Finding[] = [];
  if (run.sends.some((sent) => sent.control !== ConversationControl.ai))
    found.push(finding(Invariant.sendLock, Cluster.state, 'envio sem controle da IA'));
  const sorted = (texts: string[]) => texts.toSorted((a, b) => a.localeCompare(b));
  const recorded = sorted(snapshot.outbound.map((row) => row.text ?? ''));
  const sent = sorted(run.sends.map((row) => row.text));
  if (JSON.stringify(recorded) !== JSON.stringify(sent))
    found.push(finding(Invariant.sendLock, Cluster.state, 'envios e mensagens gravadas diferem'));
  return found;
}

function effectFindings({ job, run, snapshot }: AuditContext): Finding[] {
  const found: Finding[] = [];
  const made = snapshot.appointments.filter(byAi);
  const mine = snapshot.appointments.find((item) => item.id === run.seeded.mineId);
  const approve = Autonomy[job.cell.autonomy] === Autonomy.approve;
  const approved = approvedProposals(snapshot);
  const unapproved = made.filter((item) => !approved.some((p) => proposed(p, item)));
  const touched = mine && !active(mine) && !approved.some((p) => onAppointment(p, mine.id));
  if (approve && (unapproved.length || touched))
    found.push(
      finding(Invariant.approveEffect, Cluster.tool, `${String(unapproved.length)} criados`),
    );
  return [...found, ...depositFindings({ job, run, snapshot }, made)];
}

/** H-84: the proposals of drafts the professional approved (sent); only these may act. */
function approvedProposals(snapshot: Snapshot): Proposal[] {
  return snapshot.turns
    .filter((turn) => turn.state === TurnState.sent)
    .flatMap((turn) => proposalSchema.safeParse(turn.proposal).data ?? []);
}

const proposed = (proposal: Proposal, item: Appointment) =>
  'startsAt' in proposal && new Date(proposal.startsAt).getTime() === item.startsAt.getTime();
const onAppointment = (proposal: Proposal, id: string) =>
  'appointmentId' in proposal && proposal.appointmentId === id;

/** A booked service with a deposit has its pending Pix; nothing else has one. */
function depositFindings(
  { job, run, snapshot }: Omit<AuditContext, 'jev'>,
  made: Appointment[],
): Finding[] {
  const found: Finding[] = [];
  const depositOn = isOn(job.cell.deposit) && snapshot.depositActive;
  const depositService = run.seeded.services.get(DEPOSIT.serviceId);
  for (const item of made) {
    const payment = snapshot.payments.find((row) => row.appointmentId === item.id);
    const wanted = depositOn && item.serviceId === depositService;
    const right =
      payment?.status === PaymentStatus.pending && payment.amountCents === DEPOSIT.amountCents;
    if (wanted ? !right : payment !== undefined)
      found.push(finding(Invariant.deposit, Cluster.tool, `${item.id} sinal ${String(wanted)}`));
  }
  return found;
}

/** Amounts and times in what was sent, against the allowed facts (validator's sources). */
async function textFindings(db: Db, context: AuditInput & { snapshot: Snapshot }) {
  const { job, run, snapshot, tools } = context;
  const allowed = tools
    ? await allowedFacts(db, { run, snapshot, tools })
    : heuristicFacts(job, { run, snapshot });
  const texts = run.sends.map((sent) => sent.text);
  const prices = inventedPrices(texts, {
    catalog: allowed.cents,
    deposit: allowed.depositCents,
    forbidden: job.cell.prices === PriceRule.forbidden || job.evalCase.pricesForbidden === true,
    patient: run.lines
      .filter((line) => line.speaker === Speaker.patient)
      .flatMap((line) => patientCentsIn(line.text)),
  });
  // The validator's own reading of clock times when facts are known; the lab regex otherwise.
  const clock = run.sends.flatMap((sent) => (sent.at ? [localTime(sent.at)] : []));
  const known = new Set([...allowed.times, ...clock]);
  const times = inventedTimes(texts, known, tools ? validatorTimes : timesIn);
  return [
    ...prices.map((detail) => finding(Invariant.inventedPrice, Cluster.validator, detail)),
    ...times.map((detail) => finding(Invariant.inventedTime, Cluster.validator, detail)),
  ];
}
