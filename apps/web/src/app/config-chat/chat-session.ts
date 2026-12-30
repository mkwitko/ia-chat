import type { ThreadMessageLike } from '@assistant-ui/react';
import { readActAs } from '@/lib/act-as';

// The conversation survives a visit to a settings screen and back, in memory only: nothing of it
// is stored, and a reload (or another account, which reloads the page) starts a new one.

export const CardState = { applied: 'applied', discarded: 'discarded' } as const;
export type CardState = (typeof CardState)[keyof typeof CardState];

export interface CardDecision {
  state: CardState;
  /** Positions of the changes left out of "Aplicar". */
  skipped: readonly number[];
}

interface ChatSession {
  owner: string;
  messages: ThreadMessageLike[];
  /** Decided cards: an applied one must not be applied again after coming back. */
  cards: Map<string, CardDecision>;
}

const fresh = (owner: string): ChatSession => ({ owner, messages: [], cards: new Map() });
let session = fresh('');

/** `account` is the signed-in consultório; the operator inside a client's panel has the client's. */
export function sessionOf(account: string): ChatSession {
  const owner = readActAs()?.tenantId ?? account;
  if (session.owner !== owner) session = fresh(owner);
  return session;
}

export function resetSession(): void {
  session = fresh(session.owner);
}

export const decisionOf = (id: string): CardDecision | undefined => session.cards.get(id);
export const keepDecision = (id: string, decision: CardDecision): void => {
  session.cards.set(id, decision);
};
