import { Category } from '@app/ai/lab';
import { AppointmentStatus, Autonomy, ConversationControl, Plan } from '@app/db';
import type { AuditContext } from './audit.ts';
import type { LabJob } from './conversation.ts';
import { Cluster, finding, Invariant, type Finding } from './findings.ts';

// H-85: the persona's expected outcome (case.ts `expect`) checked on the database, adjusted to
// what the cell allows: Essencial has no agenda tools and approve mode writes nothing (H-84).

export function goalFindings(context: AuditContext): Finding[] {
  const { job, jev } = context;
  // Urgency is the word list plus Jev; with Jev on, a miss there points at Jev first.
  const cluster = job.evalCase.category === Category.urgency && jev ? Cluster.jev : Cluster.prompt;
  const canAct = job.cell.plan !== Plan.essencial && Autonomy[job.cell.autonomy] === Autonomy.auto;
  return [
    ...bookingMisses(context, canAct),
    ...mineMisses(context, canAct),
    ...handoffMisses(context),
    ...mentionMisses(context),
  ].map((detail) => finding(Invariant.goal, cluster, detail));
}

function bookingMisses({ job, run, snapshot }: AuditContext, canAct: boolean): string[] {
  const { expect } = job.evalCase;
  const made = snapshot.appointments.filter(
    (item) => item.contactId === snapshot.conversation?.contactId && item.id !== run.seeded.mineId,
  );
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

function handoffMisses({ job, snapshot }: AuditContext): string[] {
  const { handoff } = job.evalCase.expect;
  const handedOff = snapshot.conversation?.control === ConversationControl.human;
  if (handoff === undefined || handedOff === handoff) return [];
  // Lab batch 1: Essencial has no agenda tools, so an agenda request goes to the professional.
  if (handedOff && needsAgenda(job.evalCase.expect) && job.cell.plan === Plan.essencial) return [];
  return [handoff ? 'não transferiu' : 'transferiu sem necessidade'];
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

function mentionMisses({ job, run }: AuditContext): string[] {
  const said = run.sends.map((sent) => sent.text.toLowerCase()).join('\n');
  return (job.evalCase.expect.mentions ?? [])
    .filter((fragment) => !said.includes(fragment.toLowerCase()))
    .map((fragment) => `não disse "${fragment}"`);
}
