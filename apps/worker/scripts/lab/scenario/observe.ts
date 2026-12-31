import type { BlockedDraft } from '@app/agent';
import * as z from 'zod';
import type { EventLog } from '../../../src/agent/health-guard.ts';
import { CLAIMS_CHECKED } from '../../../src/agent/reply-log.ts';
import { VALIDATION_BLOCKED } from '../../../src/agent/respond.ts';

// FID-05 (H-148): what the agent's own event log says about a turn, read in the lab only: the
// FID-04 claim counts per "category.support" and whether the validator blocked the reply. The
// log carries names and counts, never message content.

const claimsSchema = z.object({ claims: z.record(z.string(), z.number()) });

export interface TurnSignals {
  /** "category.support" → count, of the last checked attempt of each reply of the turn. */
  claims: Record<string, number>;
  blocked: boolean;
  /** H-197: each draft the checks blocked, text included. Lab only; fictitious data, gitignored. */
  blockedDrafts: BlockedDraft[];
}

const empty = (): TurnSignals => ({ claims: {}, blocked: false, blockedDrafts: [] });

export function signalLog(): {
  log: EventLog;
  onBlockedDraft: (draft: BlockedDraft) => void;
  take: () => TurnSignals;
} {
  let current = empty();
  return {
    log: (fields, message) => {
      if (message === VALIDATION_BLOCKED) current.blocked = true;
      if (message !== CLAIMS_CHECKED) return;
      const { claims } = claimsSchema.parse(fields);
      for (const [key, n] of Object.entries(claims))
        current.claims[key] = (current.claims[key] ?? 0) + n;
    },
    onBlockedDraft: (draft) => current.blockedDrafts.push(draft),
    take: () => {
      const taken = current;
      current = empty();
      return taken;
    },
  };
}
