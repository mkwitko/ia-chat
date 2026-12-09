import {
  AgendaError,
  AppointmentCreator,
  bookAppointment,
  cancelAppointment,
  confirmAppointment,
  joinWaitlist,
  rescheduleAppointment,
  type AgendaResult,
  type Calendars,
  type Db,
} from '@app/db';
import { depositHold, pixCharge } from './deposit-hold.ts';
import { proposalDone, proposalHeld, type Proposal } from './proposal.ts';
import { AgendaToolName } from './shared-tools.ts';

// H-84: the professional approved a draft that carries a proposal. The action runs here through
// the same writes the tools use: the turn guard (control 'ai' and the draft's turn_version,
// checked in the write's transaction) and an idempotency key per version, so approving twice
// acts once. Nothing is sent by this module: the caller sends the draft and `messages` after.

export interface ProposalScope {
  db: Db;
  tenantId: string;
  contactId: string;
  conversationId: string;
  /** turn_version the draft was written for. */
  version: number;
  now: Date;
  calendar?: Calendars | undefined;
}

export type ProposalResult = { ok: true; messages: string[] } | { ok: false; error: string };

type Of<A extends Proposal['action']> = Extract<Proposal, { action: A }>;

export async function executeProposal(
  scope: ProposalScope,
  proposal: Proposal,
): Promise<ProposalResult> {
  switch (proposal.action) {
    case AgendaToolName.book:
      return book(scope, proposal);
    case AgendaToolName.reschedule:
      return done(proposal, await rescheduleAppointment(scope.db, moveRequest(scope, proposal)));
    case AgendaToolName.cancel:
      return done(proposal, await cancelAppointment(scope.db, onAppointment(scope, proposal)));
    case AgendaToolName.confirm:
      return done(proposal, await confirmAppointment(scope.db, onAppointment(scope, proposal)));
    case AgendaToolName.waitlist:
      return waitlist(scope, proposal);
    default:
      return proposal satisfies never;
  }
}

/** Same shape as the tools' keys (conversation, contact, version, action, target). */
function keyOf(scope: ProposalScope, action: string, target: string): string {
  return `${scope.conversationId}:${scope.contactId}:${String(scope.version)}:${action}:${target}`;
}

const turnOf = (scope: ProposalScope) => ({
  conversationId: scope.conversationId,
  version: scope.version,
});

function done(proposal: Proposal, result: AgendaResult<unknown>): ProposalResult {
  return result.ok ? { ok: true, messages: [proposalDone(proposal)] } : result;
}

async function book(
  scope: ProposalScope,
  proposal: Of<typeof AgendaToolName.book>,
): Promise<ProposalResult> {
  const { db, tenantId, contactId, now, calendar } = scope;
  const service = await db.withTenant(tenantId, (tx) =>
    tx.service.findFirst({ where: { id: proposal.serviceId, active: true } }),
  );
  if (!service) return { ok: false, error: AgendaError.serviceNotFound };
  const deposit = await depositHold(scope, service);
  const key = keyOf(scope, proposal.action, proposal.startsAt);
  // H-111: a replay finds the booking by its key; the Pix code went out with the first approval.
  const replay = await db.withTenant(tenantId, (tx) =>
    tx.appointment.findFirst({ where: { idempotencyKey: key }, select: { id: true } }),
  );
  const result = await bookAppointment(db, {
    tenantId,
    contactId,
    serviceId: service.id,
    professionalId: proposal.professionalId,
    startsAt: new Date(proposal.startsAt),
    key,
    createdBy: AppointmentCreator.ai,
    now,
    calendar,
    deposit,
    turn: turnOf(scope),
  });
  if (!result.ok) return result;
  const charge =
    deposit && !replay && (await pixCharge(db, { tenantId, appointmentId: result.value.id }));
  return charge
    ? { ok: true, messages: [proposalHeld(proposal), charge.code] }
    : { ok: true, messages: [proposalDone(proposal)] };
}

function moveRequest(scope: ProposalScope, proposal: Of<typeof AgendaToolName.reschedule>) {
  const target = `${proposal.appointmentId}:${proposal.startsAt}`;
  return {
    ...onAppointment(scope, proposal),
    professionalId: proposal.professionalId,
    startsAt: new Date(proposal.startsAt),
    key: keyOf(scope, proposal.action, target),
    createdBy: AppointmentCreator.ai,
  };
}

function onAppointment(scope: ProposalScope, proposal: { appointmentId: string }) {
  const { tenantId, contactId, now, calendar } = scope;
  const { appointmentId } = proposal;
  return { tenantId, contactId, appointmentId, now, calendar, turn: turnOf(scope) };
}

async function waitlist(scope: ProposalScope, proposal: Of<typeof AgendaToolName.waitlist>) {
  const entry = await joinWaitlist(scope.db, {
    tenantId: scope.tenantId,
    contactId: scope.contactId,
    serviceId: proposal.serviceId,
    windowStart: new Date(proposal.windowStart),
    windowEnd: new Date(proposal.windowEnd),
    periods: proposal.periods,
    weekdays: proposal.weekdays,
    turn: turnOf(scope),
  });
  if (!entry) return { ok: false as const, error: AgendaError.turnChanged };
  return { ok: true as const, messages: [proposalDone(proposal)] };
}
