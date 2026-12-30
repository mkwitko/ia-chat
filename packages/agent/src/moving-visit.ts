import { liveVisit, upcomingVisit, type MovingVisit, type Tx } from '@app/db';
import * as z from 'zod';
import type { OfferContext } from './agenda-support.ts';

// H-292 (Bernardo, 29/12/2026): a client booked at 8:00 asked for 8:30 and heard it was taken, by
// their own visit. The search now knows which visit is being moved and does not count it.

export const movingArg = z
  .uuid()
  .optional()
  .describe(
    'para remarcar: o id do agendamento que a pessoa quer trocar (listar_agendamentos_do_paciente); sem ele, o horário que ela já tem aparece como ocupado',
  );

/** The client's own live visit; undefined when the id is not one of theirs. */
export async function movingVisit(
  tx: Tx,
  { contactId, now }: OfferContext,
  id: string | undefined,
): Promise<MovingVisit | undefined> {
  if (!id || !contactId) return undefined;
  return (await liveVisit(tx, { id, contactId, now })) ?? undefined;
}

const ownVisitNote = (id: string): string =>
  `A pessoa já tem o agendamento ${id}, e os horários que batem com ele ficaram de fora como ocupados. Se ela quer trocar esse horário, consulte de novo com remarcando antes de dizer que um horário não está livre.`;

/** Searched without `remarcando` while the client has a visit: the model hears about it. */
export async function ownVisitWarning(
  tx: Tx,
  { contactId, now }: OfferContext,
  serviceId: string,
): Promise<{ ja_tem_agendamento?: string }> {
  const own = contactId && (await upcomingVisit(tx, { contactId, serviceId, now }));
  return own ? { ja_tem_agendamento: ownVisitNote(own.id) } : {};
}
