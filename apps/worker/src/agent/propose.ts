import {
  AgendaToolName,
  failure,
  proposalLabel,
  PROPOSAL_INSTRUCTION,
  PROPOSAL_KEY,
  whenLabel,
  type Proposal,
} from '@app/agent';
import { AgendaError } from '@app/db';
import type { ToolContext } from './tools.ts';

// H-84, approve mode: the effect tools check everything they would check, then record the
// action on the draft instead of writing. The approval in the panel runs it (executeProposal).

/** Records the proposal for the draft and tells the model nothing happened yet. */
export function propose(context: ToolContext, proposal: Proposal) {
  context.effects.proposal = proposal;
  return { [PROPOSAL_KEY]: proposalLabel(proposal), instrucao: PROPOSAL_INSTRUCTION };
}

type AppointmentAction = typeof AgendaToolName.cancel | typeof AgendaToolName.confirm;

/** Cancel or confirm on one of the contact's appointments, labelled from the agenda. */
export async function proposeOn(
  context: ToolContext,
  { action, appointmentId }: { action: AppointmentAction; appointmentId: string },
) {
  const { db, tenantId, contactId, timezone } = context;
  const found = await db.withTenant(tenantId, (tx) =>
    tx.appointment.findFirst({
      where: { id: appointmentId, contactId },
      include: { service: true },
    }),
  );
  if (!found) return failure(AgendaError.appointmentNotFound);
  return propose(context, {
    action,
    appointmentId,
    service: found.service.name,
    when: whenLabel(found.startsAt, timezone),
  });
}
