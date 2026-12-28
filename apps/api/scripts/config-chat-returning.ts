import { ChangeKind, type ConfigState } from '@app/core';
import { READY, type Case, type Turn } from './config-chat-cases.ts';

// H-281: existing clients do not need the doorbell. The common text stays, only theirs changes.

const FOR_CLIENTS = 'Returning';
const state = (): ConfigState => ({
  ...READY,
  place: { address: 'Rua Fictícia, 10', arrivalInstructions: 'Toque a campainha do portão' },
});

function right({ changes }: Turn): boolean {
  const texts = changes.flatMap(({ change }) =>
    change.kind === ChangeKind.message ? [change] : [],
  );
  return (
    texts.length > 0 &&
    texts.every(({ key, text }) => key.endsWith(FOR_CLIENTS) && !text.includes('{local}'))
  );
}

export const BELL_CASE: Case = {
  name: 'campainha só para quem é novo',
  said: [
    'clientes que eu já atendo não precisa mandar a mensagem da campainha, se for no horário é só entrar',
  ],
  get state() {
    return state();
  },
  right,
};
