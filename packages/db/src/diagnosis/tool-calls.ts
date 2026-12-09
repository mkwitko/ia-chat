import { MS_PER_DAY } from '@app/core';
import type { ToolOutcome } from '../../generated/prisma/enums.ts';
import type { Db } from '../index.ts';

// H-175: the base of the tool failure rate. Name, outcome and error code only (RN-38).

/** Enough for the 24 h window and the 7-day baseline, with room. */
export const TOOL_CALL_RETENTION_DAYS = 14;

export interface ToolCallInput {
  tenantId: string;
  tool: string;
  outcome: ToolOutcome;
  errorCode?: string | undefined;
}

export async function recordToolCall(db: Db, input: ToolCallInput): Promise<void> {
  const { tenantId, tool, outcome, errorCode } = input;
  await db.withTenant(tenantId, (tx) =>
    tx.toolCall.create({ data: { tenantId, tool, outcome, errorCode: errorCode ?? null } }),
  );
}

export async function pruneToolCalls(db: Db, { tenantId, now }: { tenantId: string; now: Date }) {
  const before = new Date(now.getTime() - TOOL_CALL_RETENTION_DAYS * MS_PER_DAY);
  await db.withTenant(tenantId, (tx) =>
    tx.toolCall.deleteMany({ where: { createdAt: { lt: before } } }),
  );
}
