import type { Db } from '@app/db';
import type { Spend } from './budget.ts';

export interface UsageEntry {
  tenantId: string;
  conversationId?: string | undefined;
  turnId?: string | undefined;
  task: string;
  provider: string;
  model: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  costMicroUsd: bigint;
  cacheWriteTokens?: number | null;
  reasoningTokens?: number | null;
  steps?: number;
  latencyMs?: number;
  usedFallback?: boolean;
}

export interface SpendScope {
  tenantId: string;
  conversationId?: string | undefined;
  turnId?: string | undefined;
  monthStart: Date;
}

export interface UsageStore {
  record(entry: UsageEntry): Promise<void>;
  spend(scope: SpendScope): Promise<Spend>;
}

/** ai_usage in Postgres, always inside withTenant. */
const NOTHING_SPENT = 0n;
/**
 * H-243: a contact has one conversation row for life, so its whole history counted against the cap
 * and a patient of months only got handoffs. A conversation, for the cap, is its last 24 h (the
 * same window as WhatsApp's and as our billing's).
 */
const CONVERSATION_WINDOW_MS = 86_400_000;

export function dbUsageStore(db: Db): UsageStore {
  return {
    async record({ tenantId, conversationId, turnId, ...entry }) {
      const data = {
        tenantId,
        conversationId: conversationId ?? null,
        turnId: turnId ?? null,
        ...entry,
      };
      await db.withTenant(tenantId, (tx) => tx.aiUsage.create({ data }));
    },
    async spend({ tenantId, conversationId, turnId, monthStart }) {
      const windowStart = new Date(Date.now() - CONVERSATION_WINDOW_MS);
      return db.withTenant(tenantId, async (tx) => {
        const sum = async (where: object) =>
          (await tx.aiUsage.aggregate({ _sum: { costMicroUsd: true }, where }))._sum.costMicroUsd ??
          NOTHING_SPENT;
        return {
          turn: turnId ? await sum({ turnId }) : NOTHING_SPENT,
          conversation: conversationId
            ? await sum({ conversationId, createdAt: { gte: windowStart } })
            : NOTHING_SPENT,
          tenantMonth: await sum({ createdAt: { gte: monthStart } }),
        };
      });
    },
  };
}
