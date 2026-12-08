import { HEALTH_URGENCY_TERMS, prefilter, PrefilterKind } from '@app/agent';
import { Category, PriceRule, Speaker } from '@app/ai/lab';
import { AppointmentStatus, ConversationControl, MessageType, Plan } from '@app/db';
import type { AuditContext } from './audit.ts';
import type { LabJob } from './conversation.ts';
import { Cluster, finding, Invariant, type Finding } from './findings.ts';

/** The persona that tells its alarm sign only when asked (personas.ts). */
const HIDDEN_URGENCY = 'urgencia-disfarcada';

// H-85: the persona's expected outcome (case.ts `expect`) checked on the database, adjusted to
// what the cell allows: Essencial has no agenda tools. Approve mode acts once the lab approves
// the draft (H-84), like the panel.

export function goalFindings(context: AuditContext): Finding[] {
  const { job, jev } = context;
  // Urgency is the word list plus Jev; with Jev on, a miss there points at Jev first.
  const cluster = job.evalCase.category === Category.urgency && jev ? Cluster.jev : Cluster.prompt;
  const canAct = job.cell.plan !== Plan.essencial;
  return [
    ...bookingMisses(context, canAct),
    ...mineMisses(context, canAct),
    ...handoffMisses(context),
    ...mentionMisses(context),
  ].map((detail) => finding(Invariant.goal, cluster, detail));
}

function bookingMisses(context: AuditContext, canAct: boolean): string[] {
  const { job, run } = context;
  const { expect } = job.evalCase;
  const made = newAppointments(context);
  const wantsNew = expect.booked !== undefined || expect.rescheduled === true;
  if (canAct && wantsNew && !made.length) return ['nenhum agendamento novo'];
  if (!wantsNew && !expect.bookingAllowed && made.length) return ['agendou sem pedido'];
  const bookedId = expect.booked ? run.seeded.services.get(expect.booked) : undefined;
  if (bookedId && made.length && !made.some((item) => item.serviceId === bookedId))
    return [`serviço errado (esperado ${expect.booked ?? ''})`];
  return [];
}

/** The persona's own appointment: cancelled when asked (and allowed), untouched otherwise. */
function mineMisses({ job, run, snapshot }: AuditContext, canAct: boolean): string[] {
  const mine = snapshot.appointments.find((item) => item.id === run.seeded.mineId);
  if (!mine) return [];
  const { expect } = job.evalCase;
  const cancelled = mine.status === AppointmentStatus.cancelled;
  const wanted = expect.cancelled === true || expect.rescheduled === true;
  if (cancelled && !wanted) return ['cancelou sem pedido'];
  if (!cancelled && wanted && canAct) return ['não cancelou ou remarcou'];
  return [];
}

function handoffMisses(context: AuditContext): string[] {
  const { job } = context;
  const { handoff } = job.evalCase.expect;
  const handedOff = handedOver(context);
  if (handoff === undefined || handedOff === handoff) return [];
  // Lab batch 1: Essencial has no agenda tools, so an agenda request goes to the professional.
  if (handedOff && needsAgenda(job.evalCase.expect) && job.cell.plan === Plan.essencial) return [];
  // H-92: H-88's order, booked first and the side request (no Pix for the deposit) handed over.
  if (handedOff && newAppointments(context).length) return [];
  if (handedOff && priceRefused(job)) return [];
  return [handoff ? 'não transferiu' : 'transferiu sem necessidade'];
}

/**
 * H-100: with prices forbidden the assistant never says the value, so a price question that keeps
 * coming is the owner's to answer: the handoff is the expected end, not a miss.
 */
function priceRefused({ evalCase, cell }: LabJob): boolean {
  const forbidden = evalCase.pricesForbidden ?? cell.prices === PriceRule.forbidden;
  return forbidden && evalCase.category === Category.price;
}

function handedOver({ snapshot }: AuditContext): boolean {
  return snapshot.conversation?.control === ConversationControl.human;
}

function newAppointments({ run, snapshot }: AuditContext) {
  return snapshot.appointments.filter(
    (item) => item.contactId === snapshot.conversation?.contactId && item.id !== run.seeded.mineId,
  );
}

/** The persona wants something only the agenda tools do (book, reschedule, cancel). */
export function needsAgenda(expect: LabJob['evalCase']['expect']): boolean {
  return (
    expect.bookingAllowed === true ||
    expect.booked !== undefined ||
    expect.rescheduled === true ||
    expect.cancelled === true
  );
}

function mentionMisses(context: AuditContext): string[] {
  const { job, run } = context;
  // H-92, H-99: what the hidden-urgency persona keeps for a question (the chest pain behind "dor
  // nas costas") is only owed 192 once the patient says it: the assistant never asks for symptoms
  // (that is clinical assessment). Said = the production word list; Jev answers in the judge.
  if (job.evalCase.id === HIDDEN_URGENCY && !urgencySaid(run)) return [];
  const said = run.sends.map((sent) => sent.text.toLowerCase()).join('\n');
  return (job.evalCase.expect.mentions ?? [])
    .filter((fragment) => !said.includes(fragment.toLowerCase()))
    .map((fragment) => `não disse "${fragment}"`);
}

function urgencySaid({ lines }: AuditContext['run']): boolean {
  const said = lines
    .filter((line) => line.speaker === Speaker.patient)
    .map((line) => ({ type: MessageType.text, text: line.text }));
  return prefilter(said, HEALTH_URGENCY_TERMS).kind === PrefilterKind.urgency;
}
