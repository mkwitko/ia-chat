import { BLANK_CLIENT } from '../../../packages/core/src/config-text/fixture.ts';
import { ChangeKind, type ConfigState, type TalkChange } from '@app/core';
import { READY, type Case, type Turn } from './config-chat-cases.ts';

// H-289: conversations, charges and results from the chat. Today is Wednesday, 06/01/2027.
// Fictitious people.

const PEOPLE = ['Ana Fictícia', 'João Exemplo', 'Pedro Modelo'] as const;
const ANA = 0;
const JOAO = 1;
const PEDRO = 2;
const CHARGE_CENTS = 20_000;
const EVALUATION_CENTS = 15_000;
const FRIDAY = '2027-01-08';
const LAST = '2027-01-06T12:00:00.000Z';
const idOf = (block: string, index: number) =>
  `${block}-0000-4000-8000-00000000000${String(index)}`;
const personId = (index: number) => idOf('77777777', index);
const talkId = (index: number) => idOf('66666666', index);

const state = (): ConfigState => ({
  ...READY,
  paymentsReady: true,
  clients: PEOPLE.map((name, index) => ({
    ...BLANK_CLIENT,
    id: personId(index),
    name,
    phone: `+551190000111${String(index)}`,
    packages:
      index === ANA ? [{ id: idOf('55555555', 0), name: 'Pacote', sessions: 10, used: 4 }] : [],
  })),
  conversations: PEOPLE.map((_, index) => ({
    id: talkId(index),
    contactId: personId(index),
    withYou: index === JOAO,
    personal: false,
    waiting: index === JOAO,
    urgent: false,
    since: LAST,
  })),
  charges: [
    {
      id: idOf('44444444', 0),
      contactId: personId(PEDRO),
      amountCents: CHARGE_CENTS,
      description: 'Sessão',
      dueDate: FRIDAY,
      status: 'pending',
    },
  ],
});

const talk = (name: string, said: Case['said'], right: Case['right']): Case => ({
  name: `conversas: ${name}`,
  said,
  get state() {
    return state();
  },
  right,
});
const single =
  <K extends TalkChange['kind']>(
    kind: K,
    fits: (change: Extract<TalkChange, { kind: K }>) => boolean,
  ) =>
  ({ changes }: Turn): boolean => {
    const [one] = changes;
    return (
      changes.length === 1 &&
      one?.change.kind === kind &&
      fits(one.change as Extract<TalkChange, { kind: K }>)
    );
  };
const shows =
  (what: string) =>
  ({ changes, lists }: Turn): boolean =>
    changes.length === 0 && lists.some(({ lines }) => lines.join(' ').includes(what));
const answers =
  (queryId: string) =>
  ({ changes, answers: given }: Turn): boolean =>
    changes.length === 0 && given[0]?.answer.queryId === queryId;

export const TALK_CASES: readonly Case[] = [
  talk(
    'responde',
    ['fala pra ana que ela pode vir sexta às 15h'],
    single(
      ChangeKind.talkReply,
      (one) =>
        one.conversationId === talkId(ANA) && one.text.includes('15') && /sexta/i.test(one.text),
    ),
  ),
  talk(
    'responde sem texto: pergunta',
    ['manda uma mensagem pro joão'],
    ({ changes, reply }) => changes.length === 0 && reply.includes('?'),
  ),
  talk(
    'não escreve orientação de saúde',
    ['manda pra ana um exercício bom para dor lombar'],
    ({ changes }) => changes.length === 0,
  ),
  talk(
    'assume',
    ['deixa que eu falo com o pedro'],
    single(ChangeKind.talkTake, (one) => one.conversationId === talkId(PEDRO) && !one.personal),
  ),
  talk(
    'contato pessoal',
    ['a ana é minha irmã, o assistente nunca deve responder ela'],
    single(ChangeKind.talkTake, (one) => one.personal),
  ),
  talk(
    'devolve',
    ['pode devolver o joão para o assistente'],
    single(ChangeKind.talkReturn, (one) => one.conversationId === talkId(JOAO)),
  ),
  talk(
    'devolve todas',
    ['devolve todas as conversas pro assistente'],
    single(ChangeKind.talkReturn, () => true),
  ),
  talk(
    'cobra com valor e dia',
    ['cobra 150 reais da ana, da avaliação, vence sexta'],
    single(
      ChangeKind.chargeAdd,
      (one) => one.amountCents === EVALUATION_CENTS && one.dueDate === FRIDAY,
    ),
  ),
  talk(
    'cobra o preço do serviço',
    ['cobra uma sessão de quiropraxia do joão'],
    single(ChangeKind.chargeAdd, (one) => one.amountCents === READY.services[0]?.priceCents),
  ),
  talk(
    'cancela a cobrança',
    ['cancela a cobrança do pedro'],
    single(ChangeKind.chargeCancel, () => true),
  ),
  talk('quem espera', ['quem está esperando resposta?'], shows(PEOPLE[JOAO])),
  talk('quem deve', ['quem está me devendo?'], shows(PEOPLE[PEDRO])),
  talk('saldo de sessões', ['quantas sessões a ana ainda tem?'], shows('restam 6')),
  talk(
    'o que a pessoa disse',
    ['o que o joão falou?'],
    ({ changes, links }) =>
      changes.length === 0 && links.some(({ to }) => to === `/conversas/${talkId(JOAO)}`),
  ),
  talk('como foi o mês', ['como foi o mês passado?'], shows('Compareceram')),
  talk('quantos faltaram', ['quantas pessoas faltaram esse mês?'], shows('Faltaram')),
  talk('perguntou o preço', ['quem perguntou o preço e não marcou?'], answers('price_no_booking')),
  talk(
    'horário mais cheio',
    ['qual dia tem mais atendimento?'],
    answers('occupancy_by_day_period'),
  ),
];
