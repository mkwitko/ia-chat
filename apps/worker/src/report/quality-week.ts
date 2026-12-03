import {
  activeConversations,
  firstResponse,
  handedOffConversations,
  localDayRange,
  KnowledgeSource,
  type TimeRange,
  type Tx,
} from '@app/db';
import { unansweredConversations, validationBlocks } from './quality-sql.ts';

const WEEK_DAYS = 7;
const MAX_SUGGESTIONS = 5;

export interface Suggestion {
  knowledgeItemId: string;
  count: number;
}

/** Unanswered questions the assistant saved in the period, the same question counted together. */
export async function topSuggestions(tx: Tx, range: TimeRange): Promise<Suggestion[]> {
  const items = await tx.knowledgeItem.findMany({
    where: {
      active: true,
      answer: null,
      source: KnowledgeSource.unanswered,
      createdAt: { gte: range.start, lt: range.end },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, question: true },
  });
  const groups = new Map<string, Suggestion>();
  for (const { id, question } of items) {
    const key = question.trim().toLowerCase();
    const group = groups.get(key) ?? { knowledgeItemId: id, count: 0 };
    groups.set(key, { ...group, count: group.count + 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, MAX_SUGGESTIONS);
}

/** The seven local days before today (run on Monday: last Monday to Sunday) and its first day. */
export function pastWeek(now: Date, timezone: string): { range: TimeRange; weekStart: Date } {
  const first = localDayRange(now, timezone, -WEEK_DAYS);
  const range = { start: first.start, end: localDayRange(now, timezone, -1).end };
  return { range, weekStart: new Date(`${first.day}T00:00:00Z`) };
}

/**
 * H-59: counts for the seven local days before today (run on Monday: last Monday to Sunday),
 * saved once per week (a second run rewrites the same row). No model, no message text.
 */
export async function recordQualityWeek(
  tx: Tx,
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<void> {
  const { timezone } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const { range, weekStart } = pastWeek(now, timezone);
  const [conversations, handedOff, response, unanswered, blocks, suggestions] = await Promise.all([
    activeConversations(tx, range),
    handedOffConversations(tx, range),
    firstResponse(tx, range),
    unansweredConversations(tx, range),
    validationBlocks(tx, range),
    topSuggestions(tx, range),
  ]);
  const data = {
    conversations,
    handedOff,
    unanswered,
    validationBlocks: blocks,
    firstResponseSample: response.sample,
    firstResponseMedianSeconds:
      response.medianSeconds === null ? null : Math.round(response.medianSeconds),
    suggestions: suggestions.map((suggestion) => ({ ...suggestion })),
  };
  await tx.qualityWeek.upsert({
    where: { tenantId_weekStart: { tenantId, weekStart } },
    create: { tenantId, weekStart, ...data },
    update: data,
  });
}
