import { failure } from '@app/agent';
import { AgendaError, turnStillCurrent, type Db, type Tx } from '@app/db';

// Spec 03, "Trava de envio", for side effects: a tool's write commits only while the
// conversation is still this assistant turn's (control 'ai', same turn_version). The check runs
// inside the write's transaction, with the conversation row locked.

export interface TurnScope {
  db: Db;
  tenantId: string;
  conversationId: string;
  contactId: string;
  turnVersion: number;
}

const INSTRUCTION =
  'A conversa mudou enquanto você respondia (chegou mensagem nova ou o profissional assumiu). Nada foi feito. Não repita a ação; responda à nova mensagem.';

/** The kind refusal every effect tool returns when the turn went stale. */
export const TURN_CHANGED = { ...failure(AgendaError.turnChanged), instrucao: INSTRUCTION };

export function turnOf({ conversationId, turnVersion }: TurnScope) {
  return { conversationId, version: turnVersion };
}

/**
 * Idempotency scope of the writes: the conversation and its turn_version, not the turn row. A
 * validator retry, a model fallback or a job retry (new turn row, same version) repeat the
 * same key, so the action happens once per version.
 */
export function turnKey({ conversationId, contactId, turnVersion }: TurnScope): string {
  return `${conversationId}:${contactId}:${String(turnVersion)}`;
}

/** Runs a business write under the turn check; false (nothing written) when the turn is stale. */
export function writeInTurn(scope: TurnScope, write: (tx: Tx) => Promise<unknown>) {
  return scope.db.withTenant(scope.tenantId, async (tx) => {
    if (!(await turnStillCurrent(tx, turnOf(scope)))) return false;
    await write(tx);
    return true;
  });
}
