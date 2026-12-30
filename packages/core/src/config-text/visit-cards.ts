import { ChangeKind } from './change.ts';
import { VisitOutcome, type VisitChange, type VisitPatient } from './change-visit.ts';
import { clientLabel } from './client-find.ts';
import type { Described } from './describe.ts';
import type { ApiRequest } from './requests.ts';
import type { ConfigState, VisitRef } from './state.ts';
import { localMoment, momentText, visitText, withWhom } from './visit-words.ts';

// H-287: the card and the request of each change in the agenda. The card says whether the person
// hears about it: booking and moving send the confirmation, cancelling sends nothing.

type Of<K extends VisitChange['kind']> = Extract<VisitChange, { kind: K }>;
const GONE = 'não encontrado';
const UNMARKED = 'sem marcação';
const STATUS: Readonly<Record<string, string>> = {
  scheduled: UNMARKED,
  confirmed: UNMARKED,
  completed: 'compareceu',
  no_show: 'faltou',
};
const OUTCOME = {
  [VisitOutcome.attended]: 'compareceu',
  [VisitOutcome.noShow]: 'faltou',
} as const;

const clientOf = ({ clients }: ConfigState, id: string | undefined) =>
  clients.find((one) => one.id === id);
function noticeTo(state: ConfigState, contactId: string | undefined): string {
  if (clientOf(state, contactId)?.optedOut)
    return 'A pessoa pediu para não receber mensagens: avise você';
  return state.messages.confirmationOn
    ? 'A confirmação vai pelo WhatsApp'
    : 'A confirmação automática está desligada: avise você';
}

function whoOf(patient: VisitPatient, state: ConfigState): string {
  if (!('contactId' in patient)) return `${patient.name} (cliente novo, ${patient.phone})`;
  const client = clientOf(state, patient.contactId);
  return client ? clientLabel(client) : GONE;
}

/** The client's file name, with the end of the phone; the attended person when it is another. */
const visitWho = ({ who, contactId, attendee }: VisitRef, state: ConfigState): string => {
  const client = clientOf(state, contactId);
  return attendee || !client ? who : clientLabel(client);
};

function bookCard(change: Of<'visit_book'>, state: ConfigState): Described {
  const { patient, serviceId, professionalId, startsAt } = change;
  const service = state.services.find((one) => one.id === serviceId)?.name ?? GONE;
  const when = momentText(localMoment(startsAt, state.timezone));
  const contactId = 'contactId' in patient ? patient.contactId : undefined;
  return {
    title: `Marcar ${whoOf(patient, state)}`,
    before: 'sem este horário',
    after: `${when}, ${service}${withWhom(state, professionalId)}. ${noticeTo(state, contactId)}`,
  };
}

const VISIT_CARD: {
  readonly [K in 'visit_move' | 'visit_cancel' | 'visit_mark']: (
    change: Of<K>,
    visit: VisitRef,
    state: ConfigState,
  ) => Described;
} = {
  visit_move: ({ startsAt }, visit, state) => ({
    title: `Remarcar ${visitWho(visit, state)}`,
    before: visitText(visit, state),
    after: `${momentText(localMoment(startsAt, state.timezone))}. ${noticeTo(state, visit.contactId)}`,
  }),
  visit_cancel: (_change, visit, state) => ({
    title: `Cancelar ${visitWho(visit, state)}`,
    before: visitText(visit, state),
    after: 'cancelado. A pessoa não é avisada: fale com ela',
  }),
  visit_mark: ({ outcome }, visit, state) => ({
    title: `${visitWho(visit, state)}, ${momentText(visit)}`,
    before: STATUS[visit.status] ?? GONE,
    after: OUTCOME[outcome],
  }),
};

export function describeVisit(change: VisitChange, state: ConfigState): Described {
  if (change.kind === ChangeKind.visitBook) return bookCard(change, state);
  if (change.kind === ChangeKind.waitlistLeave) {
    const entry = state.waitlist.find((one) => one.id === change.entryId);
    const title = `Lista de espera: ${entry?.who ?? GONE}`;
    return { title, before: `espera ${entry?.service ?? GONE}`, after: 'fora da lista' };
  }
  const visit = state.visits.find((one) => one.id === change.appointmentId);
  if (!visit) return { title: 'Atendimento', before: GONE, after: GONE };
  // The table is typed kind by kind; the lookup cannot be.
  const card = VISIT_CARD[change.kind] as (
    change: VisitChange,
    visit: VisitRef,
    state: ConfigState,
  ) => Described;
  return card(change, visit, state);
}

const APPOINTMENTS = '/api/agenda/appointments';
const post = (url: string, payload: object): ApiRequest => ({ method: 'POST', url, payload });

export function visitRequest(change: VisitChange): ApiRequest {
  switch (change.kind) {
    case ChangeKind.visitBook: {
      const { key, patient, serviceId, professionalId, startsAt } = change;
      const who = 'contactId' in patient ? patient : { newPatient: patient };
      return post(APPOINTMENTS, { key, serviceId, professionalId, startsAt, ...who });
    }
    case ChangeKind.visitMove: {
      const { key, appointmentId, startsAt } = change;
      return post(`${APPOINTMENTS}/${appointmentId}/reschedule`, { key, startsAt });
    }
    case ChangeKind.visitCancel:
      return post(`${APPOINTMENTS}/${change.appointmentId}/cancel`, {});
    case ChangeKind.visitMark:
      return post(`${APPOINTMENTS}/${change.appointmentId}/attendance`, {
        outcome: change.outcome,
      });
    case ChangeKind.waitlistLeave:
      return { method: 'DELETE', url: `/api/agenda/waitlist/${change.entryId}` };
  }
}

/** The day to open in the agenda. */
export function visitDay(
  change: VisitChange,
  { visits, timezone }: Pick<ConfigState, 'visits' | 'timezone'>,
): string | undefined {
  if ('startsAt' in change) return localMoment(change.startsAt, timezone).day;
  if (!('appointmentId' in change)) return undefined;
  return visits.find((one) => one.id === change.appointmentId)?.day;
}
