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

/** One effect action per turn: a draft carries a single proposal, the second is refused. */
const ONE_ACTION_ERROR = 'uma_acao_por_turno';
const ONE_ACTION_INSTRUCTION =
  'Já há uma ação proposta neste turno. Faça uma ação por vez: não repita nem proponha outra; diga ao paciente que a outra ação fica para depois.';

/** Records the proposal for the draft and tells the model nothing happened yet. */
export function propose(context: ToolContext, proposal: Proposal) {
  if (context.effects.proposal)
    return { ...failure(ONE_ACTION_ERROR), instrucao: ONE_ACTION_INSTRUCTION };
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
