import { ChangeKind, type ConfigState } from '@app/core';
import { READY, type Case, type Turn } from './config-chat-cases.ts';

// H-284: marking who was already a client. Fictitious names.

const ANA = 'Ana Fictícia';
const JOAO = 'João Exemplo';
const PEDRO = 'Pedro Modelo';
const MARIA = 'Maria Teste';
const NAMES = [ANA, JOAO, PEDRO, 'Maria Modelo', MARIA];
const state = (): ConfigState => ({
  ...READY,
  clients: NAMES.map((name, index) => ({
    id: `33333333-3333-4333-8333-33333333333${String(index)}`,
    name,
    phone: `+551190000${String(index).repeat('0000'.length)}`,
    returning: false,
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

export const CLIENT_CASES: readonly Case[] = [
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
