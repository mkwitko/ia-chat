import { confirmedSlot, failure, wantedProfessional } from '@app/agent';
import * as z from 'zod';
import type { ToolContext } from './tools.ts';

// The confirmation gate of `agendar` and `remarcar` (spec 04): the slot was offered in an earlier
// turn, the patient confirmed it, and the named professional (if any) is the one it was offered with.

export const confirmed = z
  .boolean()
  .describe('true só se o paciente já confirmou de forma explícita este horário');
export const instant = z.iso.datetime({ offset: true });

interface SlotChoice {
  serviceId: string;
  startsAt: Date;
  confirmado: boolean;
  profissional: string | undefined;
}

/** Who serves the confirmed slot, or the refusal to hand back (unknown name, not confirmed). */
export async function gateOf(context: ToolContext, choice: SlotChoice) {
  const wanted = await context.db.withTenant(context.tenantId, (tx) =>
    wantedProfessional(tx, choice.profissional),
  );
  if (!wanted.ok) return { refusal: wanted.refusal };
  const gate = await confirmedSlot(context, {
    serviceId: choice.serviceId,
    startsAt: choice.startsAt,
    confirmed: choice.confirmado,
    professionalId: wanted.id,
  });
  return gate.ok ? { professionalId: gate.professionalId } : { refusal: failure(gate.error) };
}
