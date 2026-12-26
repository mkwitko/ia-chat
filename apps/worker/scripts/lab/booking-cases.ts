import { MessageAuthor } from '@app/db';
import type { Case } from './agreement-cases.ts';

// H-265: nobody booked yet; does the real model book only a visit, and only when agreed? The clock
// is Wednesday 06/01/2027 14:00 (chat-agreement.ts). Fictitious conversations.

const { human: pro, patient } = MessageAuthor;
const AT_NINE = '2027-01-07T09:00:00-03:00';
const ASKS = 'oi, queria marcar uma sessão, tem horário essa semana?';
const SURE = 'pode ser';
const OFFER = 'quinta às 9h, consegue?';

type NewVisit = Omit<Case, 'appointments'>;
const cases: NewVisit[] = [
  {
    name: 'nova: aceitou a oferta',
    said: [
      [patient, ASKS],
      [pro, OFFER],
      [patient, SURE],
    ],
    moves: AT_NINE,
  },
  {
    name: 'nova: o profissional aceitou o pedido',
    said: [
      [patient, 'minha lombar travou de novo, consegue me encaixar amanhã 15h?'],
      [pro, 'consigo sim'],
    ],
    moves: '2027-01-07T15:00:00-03:00',
  },
  {
    name: 'nova: afirmou como decidida',
    said: [
      [patient, 'preciso voltar aí, a dor voltou'],
      [pro, 'vem amanhã 9 então, te espero'],
    ],
    moves: AT_NINE,
  },
  {
    name: 'nova: a última combinação vale',
    said: [
      [patient, ASKS],
      [pro, OFFER],
      [patient, 'de manhã não dá, tem à tarde?'],
      [pro, 'sexta 16h30'],
      [patient, 'fechado!'],
    ],
    moves: '2027-01-08T16:30:00-03:00',
  },
  {
    name: 'nova: para a mãe',
    said: [
      [patient, 'minha mãe quer fazer uma sessão com você'],
      [pro, 'legal, amanhã às 9h pra ela?'],
      [patient, 'ela vai sim, obrigada'],
    ],
    moves: AT_NINE,
  },
  {
    name: 'nova: só a pergunta',
    said: [
      [patient, ASKS],
      [pro, OFFER],
    ],
    moves: null,
  },
  {
    name: 'nova: pediu e ninguém aceitou',
    said: [
      [pro, 'oi! tudo bem?'],
      [patient, 'tudo! tem amanhã às 9h pra sessão?'],
    ],
    moves: null,
  },
  {
    name: 'nova: vai ver',
    said: [
      [patient, ASKS],
      [pro, OFFER],
      [patient, 'vou ver com meu chefe e te aviso'],
    ],
    moves: null,
  },
  {
    name: 'nova: dois horários e um sim',
    said: [
      [patient, ASKS],
      [pro, 'quinta às 9h ou às 10h'],
      [patient, SURE],
    ],
    moves: null,
  },
  {
    name: 'nova: desmarcou depois',
    said: [
      [pro, 'sua sessão fica amanhã às 9h então'],
      [patient, 'ok'],
      [patient, 'putz, não vou conseguir amanhã, depois te chamo'],
    ],
    moves: null,
  },
  {
    name: 'nova: sem dia',
    said: [
      [patient, 'queria marcar uma sessão'],
      [pro, 'costumo ter horário às 9h'],
      [patient, SURE],
    ],
    moves: null,
  },
  {
    name: 'nova: almoço com amigo',
    said: [
      [pro, 'bora almoçar amanhã 12h30?'],
      [patient, 'bora, fechado'],
    ],
    moves: null,
  },
  {
    name: 'nova: futebol',
    said: [
      [patient, 'amanhã 20h tem jogo, vai?'],
      [pro, 'vou sim, combinado'],
    ],
    moves: null,
  },
  {
    name: 'nova: ligação',
    said: [
      [patient, 'posso te ligar amanhã às 9h pra falar da nota fiscal?'],
      [pro, 'pode sim'],
    ],
    moves: null,
  },
  {
    name: 'nova: entrega da maca',
    said: [
      [patient, 'a entrega da maca fica amanhã às 9h, ok?'],
      [pro, 'ok, combinado'],
    ],
    moves: null,
  },
];
export const BOOKING_CASES: Case[] = cases.map((one) => ({ ...one, appointments: [] }));
