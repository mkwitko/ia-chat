import type { AppointmentCreator, CalendarSyncState } from '../../generated/prisma/enums.ts';
import type { Calendars } from '../calendar/link.ts';
import type { TurnRef } from '../conversation/send-lock.ts';

// Business outcomes of the agenda (spec 05). The codes are what the assistant tools return.

export const AgendaError = {
  slotTaken: 'slot_taken',
  slotUnavailable: 'horario_indisponivel',
  serviceNotFound: 'servico_nao_encontrado',
  appointmentNotFound: 'agendamento_nao_encontrado',
  tooLateToCancel: 'cancelamento_fora_do_prazo',
  /** H-301: past the notice, only another time on the same day. */
  sameDayOnly: 'remarcar_so_no_mesmo_dia',
  limitReached: 'limite_de_agendamentos',
  noProfessional: 'sem_profissional',
  /** The named professional does not exist or does not perform the service. */
  professionalNotFound: 'profissional_nao_encontrado',
  notMarkable: 'presenca_indisponivel',
  notStarted: 'atendimento_nao_comecou',
  /** Google Calendar could not be read: nothing is offered or booked (spec 05, A-13). */
  calendarUnavailable: 'agenda_externa_indisponivel',
  /** Booked here, but Google rejected the event: not confirmed to the patient. */
  notSynced: 'agendamento_nao_sincronizado',
  /** The conversation moved on (new message or human control) while the tool ran: nothing done. */
  turnChanged: 'conversa_mudou',
  /** H-131: an open waitlist offer holds the slot for another client; the panel may go on. */
  slotHeld: 'horario_reservado',
} as const;
export type AgendaError = (typeof AgendaError)[keyof typeof AgendaError];

export type AgendaResult<T> = { ok: true; value: T } | { ok: false; error: AgendaError };

/** Thrown inside a transaction to roll it back with a business reason. */
export class AgendaFailure extends Error {
  readonly code: AgendaError;
  constructor(code: AgendaError) {
    super(code);
    this.code = code;
  }
}

export interface AppointmentView {
  calendarSync: CalendarSyncState;
  id: string;
  startsAt: Date;
  endsAt: Date;
  serviceName: string;
  /** Present when the query included the professional (assistant tools). */
  professionalName?: string | undefined;
  status: string;
  /** H-273: 2 for a couple in consecutive slots. */
  people: number;
}

/** RF-45: future appointments one patient may hold (hypothesis: 2; configurable later). */
export const MAX_FUTURE_APPOINTMENTS = 2;

/** Postgres SQLSTATE of an exclusion_violation. */
const EXCLUSION_VIOLATION = '23P01';

export function isExclusionViolation(error: unknown): boolean {
  if (!(error instanceof Object)) return false;
  const text = JSON.stringify(error, Object.getOwnPropertyNames(error));
  return text.includes(EXCLUSION_VIOLATION) || text.includes('appointments_no_overlap');
}

/** H-131: raised by the trigger `appointments_respect_holds` (an open waitlist offer). */
const HOLD_VIOLATION = 'slot_held_by_offer';

/** Another booking (exclusion constraint) or an offer's hold (trigger) took the slot first. */
export function isSlotConflict(error: unknown): boolean {
  if (isExclusionViolation(error)) return true;
  if (!(error instanceof Object)) return false;
  return JSON.stringify(error, Object.getOwnPropertyNames(error)).includes(HOLD_VIOLATION);
}

export interface CancelRequest {
  /** The professional (human) is not bound by the patient's notice window (RF-44 is for patients). */
  createdBy?: AppointmentCreator;
  tenantId: string;
  contactId: string;
  appointmentId: string;
  now: Date;
  calendar?: Calendars | undefined;
  turn?: TurnRef | undefined;
}
