import type { MessageView } from '../inbox/inbox-api';
import { Author } from '../inbox/inbox-api';
import type { CustomerAppointment } from './customers-types';

const COMPLETED = 'completed';
const NO_SHOW = 'no_show';

export interface AttendanceTally {
  came: number;
  missed: number;
}

/** How many times the person came and missed, from the marked appointments only. */
export function attendanceOf(appointments: readonly CustomerAppointment[]): AttendanceTally {
  return {
    came: appointments.filter((item) => item.status === COMPLETED).length,
    missed: appointments.filter((item) => item.status === NO_SHOW).length,
  };
}

export interface MessageTally {
  /** Messages the person sent (the imported history counts: it is their past too). */
  fromPatient: number;
  total: number;
  lastAt: string | null;
}

export function messagesOf(messages: readonly MessageView[]): MessageTally {
  return {
    fromPatient: messages.filter((item) => item.author === Author.patient).length,
    total: messages.length,
    lastAt: messages.at(-1)?.at ?? null,
  };
}
