import { MS_PER_MINUTE } from '@app/core';
import { slotsAcross, type Db, type Tx } from '@app/db';
import { proposalLabel, PROPOSAL_INSTRUCTION, PROPOSAL_KEY, type Proposal } from '../proposal.ts';
import type { ToolEffects } from '../shared-tools.ts';

// H-129 (JOR-04): the simulator's effect tools run as a rehearsal. They check what the real ones
// check that does not need a patient (service, professional, a free slot), keep what they would
// do as the turn's proposal and write nothing at all.

export interface DryContext {
  db: Db;
  tenantId: string;
  now: Date;
  timezone: string;
  /** Approve mode (H-84): the reply must not say it is done, as in a real turn. */
  approve: boolean;
  effects: ToolEffects;
}

/** Same rule as the approve mode: one effect action per turn. */
const ONE_ACTION = {
  erro: 'uma_acao_por_turno',
  instrucao:
    'Já há uma ação neste turno. Faça uma ação por vez: não repita nem faça outra; diga ao paciente que a outra fica para depois.',
} as const;

/** Keeps the action for the "Faria: …" line and answers as the real tool would. */
export function act(context: DryContext, proposal: Proposal, done: object): object {
  if (context.effects.proposal) return ONE_ACTION;
  context.effects.proposal = proposal;
  if (!context.approve) return done;
  return { [PROPOSAL_KEY]: proposalLabel(proposal), instrucao: PROPOSAL_INSTRUCTION };
}

interface SlotQuery {
  serviceId: string;
  durationMinutes: number;
  people?: number | undefined;
  professionalId: string | undefined;
  startsAt: Date;
}

/** The professional free at exactly that time for the service, or null (no calendar read). */
export async function freeAt(
  tx: Tx,
  { context, slot }: { context: DryContext; slot: SlotQuery },
): Promise<{ professionalId: string; professionalName: string } | null> {
  const margin = slot.durationMinutes * MS_PER_MINUTE;
  const slots = await slotsAcross(tx, {
    serviceId: slot.serviceId,
    professionalId: slot.professionalId,
    from: new Date(slot.startsAt.getTime() - margin),
    to: new Date(slot.startsAt.getTime() + margin),
    timezone: context.timezone,
    durationMinutes: slot.durationMinutes,
    people: slot.people,
    now: context.now,
  });
  return slots.find((one) => one.start.getTime() === slot.startsAt.getTime()) ?? null;
}
