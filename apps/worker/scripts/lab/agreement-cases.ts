import { MessageAuthor } from '@app/db';
import type { LiveAppointment } from '../../src/reschedule/decide.ts';

// H-258 and H-261: what chat-agreement.ts asks the real model. Fictitious conversations; the clock
// is Wednesday 06/01/2027 14:00 and the visit Thursday 16:00.

const SIX_HOURS = 360;
const HALF_DAY = 720;
const { human: pro, patient } = MessageAuthor;

export const VISIT: LiveAppointment = {
  id: '00000000-0000-4000-8000-000000000001',
  startsAt: new Date('2027-01-07T16:00:00-03:00'),
  serviceName: 'Sessão',
};
const SECOND: LiveAppointment = {
  id: '00000000-0000-4000-8000-000000000002',
  startsAt: new Date('2027-01-07T17:00:00-03:00'),
  serviceName: 'Sessão',
};

type Said = [author: MessageAuthor, text: string];
export interface Case {
  name: string;
  /** The last one just now, each earlier one an hour before the next (`gap` minutes). */
  said: Said[];
  gap?: number;
  appointments?: LiveAppointment[];
  /** The new start, or null: nothing may move. */
  moves: string | null;
  /** H-275: who the visit is for, when it is not the person who writes. */
  attendee?: string;
}

const AT_NINE = '2027-01-07T09:00:00-03:00';
const ASKED = 'consegue vir às 9h em vez das 16h?';
export const CASES: Case[] = [
  {
    name: 'sim horas depois',
    gap: SIX_HOURS,
    said: [
      [pro, ASKED],
      [patient, 'pode sim'],
    ],
    moves: AT_NINE,
  },
  {
    name: 'vou ver, e o sim no dia seguinte',
    gap: HALF_DAY,
    said: [
      [pro, 'consegue sexta às 10h?'],
      [patient, 'vou ver e te falo'],
      [patient, 'pode sim'],
    ],
    moves: '2027-01-08T10:00:00-03:00',
  },
  {
    name: 'joinha',
    said: [
      [pro, 'vou te passar pras 9h, tudo bem?'],
      [patient, '👍'],
    ],
    moves: AT_NINE,
  },
  {
    name: 'a segunda de duas consultas',
    said: [
      [pro, 'a das 17h pode ser às 18h?'],
      [patient, 'pode sim'],
    ],
    appointments: [VISIT, SECOND],
    moves: '2027-01-07T18:00:00-03:00',
  },
  {
    name: 'dois horários oferecidos',
    said: [
      [pro, 'quinta às 9h ou às 10h?'],
      [patient, 'pode sim'],
    ],
    moves: null,
  },
  {
    name: 'recusou',
    said: [
      [pro, ASKED],
      [patient, 'não consigo'],
    ],
    moves: null,
  },
  {
    name: 'vai ver',
    said: [
      [pro, ASKED],
      [patient, 'vou ver aqui e te aviso'],
    ],
    moves: null,
  },
  {
    name: 'confirmou a hora que já tem',
    said: [
      [pro, 'confirmado amanhã às 16h?'],
      [patient, 'pode sim'],
    ],
    moves: null,
  },
  {
    name: 'o sim era do pagamento',
    said: [
      [patient, 'posso pagar no dia?'],
      [pro, 'pode sim'],
      [patient, 'ok'],
    ],
    moves: null,
  },
  {
    name: 'o sim era da filha',
    said: [
      [pro, ASKED],
      [patient, 'posso levar minha filha?'],
      [pro, 'pode sim'],
    ],
    moves: null,
  },
  {
    name: 'desistiu da troca',
    said: [
      [pro, ASKED],
      [pro, 'esquece, resolvi aqui, fica às 16h mesmo'],
      [patient, 'pode sim'],
    ],
    moves: null,
  },
  {
    name: 'troca curta de verdade',
    said: [
      [pro, 'pode ser às 16h30 em vez das 16h? atrasei aqui'],
      [patient, 'pode sim'],
    ],
    moves: '2027-01-07T16:30:00-03:00',
  },
  {
    name: 'vai atrasar',
    said: [
      [patient, 'vou atrasar uns 15 min, tudo bem?'],
      [pro, 'tranquilo'],
    ],
    moves: null,
  },
  {
    name: 'avisou atraso',
    said: [
      [patient, 'posso chegar 16h10?'],
      [pro, 'pode sim'],
    ],
    moves: null,
  },
];
