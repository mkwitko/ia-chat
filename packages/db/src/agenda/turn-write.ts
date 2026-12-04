import type { Tx } from '../index.ts';
import { withStageSync } from '../customers/sync.ts';
import { turnStillCurrent, type TurnRef } from '../conversation/send-lock.ts';
import { AgendaError, AgendaFailure } from './types.ts';

// How an agenda write runs in its transaction: the stage sync, the assistant's turn guard
// (spec 03, "Trava de envio") and the per-key serialization of repeated actions.

/** The customer's stage history follows the booking, in the same transaction (spec 10, "Clientes"). */
// Assistant writes end with the send lock's check, in this transaction (spec 03): the row lock
// is taken after the work (which may read Google busy times), so it is never held across the
// network, and still before the commit, so a bump committed first rolls the write back.
export const synced =
  <T>(req: SyncedRequest, work: (tx: Tx) => Promise<T>) =>
  async (tx: Tx) => {
    const value = await withStageSync(tx, req, () => work(tx));
    if (req.turn && !(await turnStillCurrent(tx, req.turn)))
      throw new AgendaFailure(AgendaError.turnChanged);
    return value;
  };

export interface SyncedRequest {
  tenantId: string;
  contactId: string;
  now: Date;
  turn?: TurnRef | undefined;
}

/** Two workers repeating the same action wait for each other, so the second finds the first. */
export async function lockKey(tx: Tx, key: string): Promise<void> {
  await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${key}))`;
}
