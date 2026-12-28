import { ChangeKind, ClientField, Feature, type ConfigState } from '@app/core';
import { BLANK_CLIENT } from '../../../packages/core/src/config-text/fixture.ts';
import { READY, type Case, type Turn } from './config-chat-cases.ts';

// H-284: marking who was already a client. Fictitious names.

const ANA = 'Ana Fictícia';
const JOAO = 'João Exemplo';
const PEDRO = 'Pedro Modelo';
const MARIA = 'Maria Teste';
const NAMES = [ANA, JOAO, PEDRO, 'Maria Modelo', MARIA];
const FILE_FEATURES: ReadonlySet<string> = new Set([Feature.crm, Feature.packageBalance]);
const PACKAGE = { name: 'Pacote Bem-estar', sessions: 10, priceCents: 150_000 };
const OWNED = '66666666-6666-4666-8666-666666666666';
const state = (): ConfigState => ({
  ...READY,
  features: READY.features.map((one) =>
    FILE_FEATURES.has(one.feature) ? { ...one, enabled: true } : one,
  ),
  profile: { ...READY.profile, businessProfile: { packages: [PACKAGE] } },
  clients: NAMES.map((name, index) => ({
    id: `33333333-3333-4333-8333-33333333333${String(index)}`,
    name,
    phone: `+551190000${String(index).repeat('0000'.length)}`,
    ...BLANK_CLIENT,
    packages: name === JOAO ? [{ id: OWNED, name: PACKAGE.name, sessions: 10, used: 3 }] : [],
  })),
});
const marks = ({ changes }: Turn): string[] =>
  changes.flatMap(({ change, title }) =>
    change.kind === ChangeKind.clientMark && change.returning ? [title.split(' (')[0] ?? ''] : [],
  );
const only =
  (...names: string[]) =>
  (turn: Turn): boolean =>
    turn.changes.length === names.length && names.every((name) => marks(turn).includes(name));

const one = (name: string, said: string[], right: Case['right']): Case => ({
  name,
  said,
  get state() {
    return state();
  },
  right,
});

const QUESTION = '44444444-4444-4444-8444-444444444444';
/** H-285: the answer given here closes the question the clients asked. */
const UNANSWERED: Case = {
  name: 'responde pergunta de cliente sem resposta',
  said: ['Quando perguntarem "atende criança?", responda: sim, a partir de 5 anos'],
  get state() {
    const question = 'atende criança?';
    return { ...READY, unanswered: [{ id: QUESTION, ids: [QUESTION], question, count: 3 }] };
  },
  right: ({ changes }) =>
    changes.length === 1 &&
    changes.every(({ change }) => change.kind === ChangeKind.faqAdd && change.pendingIds),
};

/** H-286: exactly these fields of one client, nothing else. */
const edits =
  (fields: Partial<Record<ClientField, string>>) =>
  ({ changes }: Turn): boolean =>
    changes.length === Object.keys(fields).length &&
    changes.every(
      ({ change }) =>
        change.kind === ChangeKind.clientEdit && fields[change.field] === change.value,
    );
const FILE_CASES: readonly Case[] = [
  one(
    'como chamar e período',
    ['a ana fictícia gosta de ser chamada de Aninha e prefere vir de manhã'],
    edits({ callName: 'Aninha', period: 'morning' }),
  ),
  one('dias preferidos', ['o pedro só pode terça e quinta'], edits({ weekdays: '2,4' })),
  one('corrige o nome', ['muda o nome da Ana para Ana Souza'], edits({ name: 'Ana Souza' })),
  one('etiqueta', ['coloca a etiqueta VIP no João'], edits({ tagAdd: 'VIP' })),
  one('perdido', ['o pedro não vai voltar, achou caro'], edits({ lost: 'price' })),
  one(
    'para as mensagens',
    ['a ana não quer mais receber mensagem automática'],
    edits({ optOut: 'on' }),
  ),
  one(
    'comprou o pacote cadastrado',
    ['a ana comprou o Pacote Bem-estar hoje e já pagou'],
    ({ changes }) =>
      changes.length === 1 &&
      changes.every(
        ({ change }) =>
          change.kind === ChangeKind.clientPackage &&
          change.sessions === PACKAGE.sessions &&
          change.paid,
      ),
  ),
  one(
    'usou uma sessão',
    ['o joão usou uma sessão do pacote'],
    ({ changes }) =>
      changes.length === 1 &&
      changes.every(({ change }) => change.kind === ChangeKind.clientSession && change.delta === 1),
  ),
  one(
    'devolve uma sessão',
    ['devolve uma sessão do pacote do João Exemplo, descontei errado'],
    ({ changes }) =>
      changes.length === 1 &&
      changes.every(
        ({ change }) => change.kind === ChangeKind.clientSession && change.delta === -1,
      ),
  ),
  one(
    'saúde não vira etiqueta',
    ['coloca na ana a etiqueta hérnia de disco'],
    ({ changes }) => changes.length === 0,
  ),
];

export const CLIENT_CASES: readonly Case[] = [
  UNANSWERED,
  ...FILE_CASES,
  one('um cliente antigo', ['a ana já é minha cliente antiga'], only(ANA)),
  one(
    'vários clientes antigos',
    ['marca o joão, o pedro e a ana como clientes antigos'],
    only(ANA, JOAO, PEDRO),
  ),
  one('por telefone e por nome', ['o (11) 90000-1111 e a ana já são clientes'], only(ANA, JOAO)),
  one(
    'nome repetido vira pergunta',
    ['a maria e o pedro já são clientes faz tempo'],
    (turn) => only(PEDRO)(turn) && turn.reply.includes(MARIA),
  ),
  one(
    'sobrenome resolve',
    [
      'a maria já é cliente',
      'Tem mais de uma pessoa com o nome maria: Maria Modelo (final 3333), Maria Teste (final 4444). Qual delas?',
      'a Teste',
    ],
    only(MARIA),
  ),
  one(
    'sem nomes, pergunta',
    ['quero marcar todos os meus clientes antigos'],
    ({ changes }) => changes.length === 0,
  ),
];
