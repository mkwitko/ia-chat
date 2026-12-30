import * as z from 'zod';
import { DayPeriod, ONE_PERSON, TWO_PEOPLE } from '@app/core';
import { AgendaToolName } from './shared-tools.ts';

// H-84, approve mode: an effect tool records what it would do instead of doing it. The draft
// carries the proposal; the professional's approval runs it through the same guarded writes
// (proposal-execute.ts) before the draft goes out.

const LOCALE = 'pt-BR';
const WHEN: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
};
const DAY: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit' };

const SATURDAY = 6;
const id = z.uuid();
const instant = z.iso.datetime({ offset: true });
/** What the professional and the patient read: the service and the time, made by code. */
const label = { service: z.string(), when: z.string() };

export const proposalSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal(AgendaToolName.book),
    serviceId: id,
    professionalId: id.optional(),
    /** H-155: who is attended, when it is not the contact. */
    attendeeName: z.string().optional(),
    /** H-273: 2 for a couple in consecutive slots. */
    people: z.int().min(ONE_PERSON).max(TWO_PEOPLE).optional(),
    startsAt: instant,
    ...label,
  }),
  z.object({
    action: z.literal(AgendaToolName.reschedule),
    appointmentId: id,
    professionalId: id.optional(),
    /** H-155: who is attended, when it is not the contact. */
    attendeeName: z.string().optional(),
    startsAt: instant,
    ...label,
  }),
  z.object({ action: z.literal(AgendaToolName.cancel), appointmentId: id, ...label }),
  z.object({ action: z.literal(AgendaToolName.confirm), appointmentId: id, ...label }),
  z.object({
    action: z.literal(AgendaToolName.waitlist),
    serviceId: id,
    windowStart: instant,
    windowEnd: instant,
    /** H-131: what the client accepts; absent in proposals made before JOR-05. */
    periods: z.array(z.enum(DayPeriod)).optional(),
    weekdays: z.array(z.int().min(0).max(SATURDAY)).optional(),
    ...label,
  }),
]);
export type Proposal = z.infer<typeof proposalSchema>;
export type ProposalAction = Proposal['action'];

/** "sexta-feira, 05/12, 15:00" in the tenant's time zone. */
export function whenLabel(startsAt: Date, timezone: string): string {
  return startsAt.toLocaleString(LOCALE, { ...WHEN, timeZone: timezone });
}

/** "de 05/12 a 20/12" for a waitlist window. */
export function windowLabel({ from, to }: { from: Date; to: Date }, timezone: string): string {
  const day = (date: Date) => date.toLocaleDateString(LOCALE, { ...DAY, timeZone: timezone });
  return `de ${day(from)} a ${day(to)}`;
}

const PLANNED: Record<ProposalAction, (p: Proposal) => string> = {
  [AgendaToolName.book]: (p) => `agendar ${p.service}, ${p.when}`,
  [AgendaToolName.reschedule]: (p) => `remarcar ${p.service} para ${p.when}`,
  [AgendaToolName.cancel]: (p) => `cancelar ${p.service}, ${p.when}`,
  [AgendaToolName.confirm]: (p) => `confirmar a presença em ${p.service}, ${p.when}`,
  [AgendaToolName.waitlist]: (p) => `pôr na lista de espera de ${p.service}, ${p.when}`,
};

const DONE: Record<ProposalAction, (p: Proposal) => string> = {
  [AgendaToolName.book]: (p) => `Agendado: ${p.service}, ${p.when}.`,
  [AgendaToolName.reschedule]: (p) => `Remarcado: ${p.service}, ${p.when}.`,
  [AgendaToolName.cancel]: (p) => `Cancelado: ${p.service}, ${p.when}.`,
  [AgendaToolName.confirm]: (p) => `Presença confirmada: ${p.service}, ${p.when}.`,
  [AgendaToolName.waitlist]: (p) =>
    `Você está na lista de espera de ${p.service}, ${p.when}. Se abrir um horário, eu aviso.`,
};

/** The panel's "Ao aprovar: …" line. */
export const proposalLabel = (proposal: Proposal): string => PLANNED[proposal.action](proposal);

/** "Ao aprovar: passa a conversa para você": the draft's turn called transferir_para_humano. */
export const HANDOFF_LABEL = 'passa a conversa para você';
const AND = ' e ';

/** Everything the approval does, for the panel; null when it only sends the text. */
export function draftActionLabel(proposal: Proposal | null, handoff: boolean): string | null {
  const parts = [proposal && proposalLabel(proposal), handoff ? HANDOFF_LABEL : null];
  const label = parts.filter((part) => part !== null).join(AND);
  return label || null;
}

/** The message code sends after the approved draft, once the write committed. */
export const proposalDone = (proposal: Proposal): string => DONE[proposal.action](proposal);

/** What an effect tool answers in approve mode, so the reply never says it is done. */
export const PROPOSAL_KEY = 'proposta';
export const PROPOSAL_INSTRUCTION =
  'Nada foi feito ainda: o profissional aprova esta ação antes de a sua mensagem sair, e a confirmação vai ao cliente numa mensagem automática logo depois. Não diga que está agendado, remarcado, cancelado ou confirmado; diga que já vai confirmar.';
