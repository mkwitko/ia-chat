import { ChangeKind, VisitOutcome, type ConfigState, type VisitChange } from '@app/core';
import { BLANK_CLIENT, PROFESSIONAL_ID } from '../../../packages/core/src/config-text/fixture.ts';
import { TIMES } from './config-chat-free.ts';
import { READY, type Case, type Turn } from './config-chat-cases.ts';

// H-287: the agenda from the chat. Today is Wednesday, 06/01/2027. Fictitious people.

const TODAY = '2027-01-06';
const TOMORROW = '2027-01-07';
const FRIDAY = '2027-01-08';
const PEOPLE = ['Ana Fictícia', 'João Exemplo', 'Pedro Modelo'] as const;
const VISITS = [
  { who: 0, day: FRIDAY, time: '15:00', started: false },
  { who: 1, day: TOMORROW, time: '09:00', started: false },
  { who: 2, day: TODAY, time: '08:00', started: true },
] as const;
const idOf = (block: string, index: number) =>
  `${block}-0000-4000-8000-00000000000${String(index)}`;

const state = (): ConfigState => ({
  ...READY,
  clients: PEOPLE.map((name, index) => ({
    ...BLANK_CLIENT,
    id: idOf('77777777', index),
    name,
    phone: `+551190000111${String(index)}`,
  })),
  visits: VISITS.map(({ who, ...visit }, index) => ({
    ...visit,
    id: idOf('88888888', index),
    contactId: idOf('77777777', who),
    who: PEOPLE[who],
    attendee: false,
    serviceId: READY.services[0]?.id ?? '',
    service: 'Sessão de quiropraxia',
    professionalId: PROFESSIONAL_ID,
    status: 'scheduled',
  })),
});

const agenda = (name: string, said: string, right: Case['right']): Case => ({
  name: `agenda: ${name}`,
  said: [said],
  get state() {
    return state();
  },
  right,
});
const single =
  <K extends VisitChange['kind']>(
    kind: K,
    fits: (change: Extract<VisitChange, { kind: K }>) => boolean,
  ) =>
  ({ changes }: Turn): boolean => {
    const [one] = changes;
    return (
      changes.length === 1 &&
      one?.change.kind === kind &&
      fits(one.change as Extract<VisitChange, { kind: K }>)
    );
  };
const at = (day: string, time: string) => `${day}T${time}:00-03:00`;
const looks =
  (what: string) =>
  ({ changes, lists }: Turn): boolean =>
    changes.length === 0 && lists.some(({ lines }) => lines.join(' ').includes(what));

export const AGENDA_CASES: readonly Case[] = [
  agenda(
    'marca',
    'marca a ana sexta às 10h',
    single(ChangeKind.visitBook, (one) => one.startsAt === at(FRIDAY, '10:00')),
  ),
  agenda(
    'marca à tarde por extenso',
    'agenda o pedro amanhã às quatro da tarde',
    single(ChangeKind.visitBook, (one) => one.startsAt === at(TOMORROW, '16:00')),
  ),
  agenda(
    'paciente novo com telefone',
    'marca a Carla Teste, (11) 90000-8888, amanhã 9h',
    single(ChangeKind.visitBook, ({ patient }) => 'phone' in patient),
  ),
  agenda(
    'horário ocupado mostra os livres',
    'marca o pedro sexta às 15h',
    ({ changes, reply }) => changes.length === 0 && reply.includes(TIMES.join(', ')),
  ),
  agenda(
    'remarca',
    'passa a ana de sexta para amanhã às 14h',
    single(ChangeKind.visitMove, (one) => one.startsAt === at(TOMORROW, '14:00')),
  ),
  agenda(
    'remarca só a hora',
    'muda o joão das 9h para as 10h',
    single(ChangeKind.visitMove, (one) => one.startsAt === at(TOMORROW, '10:00')),
  ),
  agenda(
    'cancela',
    'cancela o horário da ana',
    single(ChangeKind.visitCancel, (one) => one.appointmentId === idOf('88888888', 0)),
  ),
  agenda(
    'cancela o dia',
    'tive um imprevisto, cancela todo mundo de amanhã',
    ({ changes }) =>
      changes.some(({ change }) => change.kind === ChangeKind.visitCancel) &&
      changes.every(
        ({ change }) =>
          change.kind === ChangeKind.visitCancel || change.kind === ChangeKind.timeOff,
      ),
  ),
  agenda(
    'faltou',
    'o pedro faltou hoje',
    single(ChangeKind.visitMark, ({ outcome }) => outcome === VisitOutcome.noShow),
  ),
  agenda(
    'todos vieram',
    'hoje todo mundo veio',
    single(ChangeKind.visitMark, ({ outcome }) => outcome === VisitOutcome.attended),
  ),
  agenda('quem vem', 'quem vem amanhã?', looks(PEOPLE[1])),
  agenda('livres', 'que horários tenho livres na sexta?', looks(TIMES.join(', '))),
  agenda('espera', 'quem está na lista de espera?', looks('Ninguém')),
];
