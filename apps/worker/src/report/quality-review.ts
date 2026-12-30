import { randomInt } from 'node:crypto';
import { loadTenantContext } from '@app/agent';
import {
  profileFacts,
  QUALITY_REVIEW_LIMITS,
  reviewConversation,
  reviewFits,
  reviewLines,
  type Chat,
  type JudgeExample,
  type ReviewMessage,
} from '@app/ai';
import { localDayRange, MessageAuthor, type Db, type TimeRange, type Tx } from '@app/db';

// H-79: the daily review of answers. For each tenant the operator turned on, up to N
// conversations of the previous local day are graded by the judge, under the caps of QUALITY_REVIEW_LIMITS.
// The model runs outside any transaction; each grade is stored in its own short one.

const CANDIDATES = 200;
const SHUFFLE_RANGE = 1_000_000;
const NO_NEURONS = 0;
const YESTERDAY = -1;

export type ReviewLog = (fields: object, message: string) => void;
const REVIEW_FAILED = 'quality_review.judge_failed';
const UNKNOWN = 'unknown';

interface Plan {
  facts: string;
  names: string[];
  reviewDay: Date;
  spent: { reviews: number; neurons: number };
  conversations: { id: string; contactName: string | null; messages: ReviewMessage[] }[];
}

/** Conversations the assistant answered in the day and the judge has not graded yet. */
async function candidates(
  tx: Tx,
  { range, reviewDay, take }: { range: TimeRange; reviewDay: Date; take: number },
) {
  const rows = await tx.conversation.findMany({
    where: {
      messages: {
        some: {
          author: MessageAuthor.ai,
          imported: false,
          createdAt: { gte: range.start, lt: range.end },
        },
      },
      qualityReviews: { none: { reviewDay } },
    },
    take: CANDIDATES,
    select: { id: true, contact: { select: { name: true } } },
  });
  // ponytail: random sample in memory over at most CANDIDATES rows; SQL sampling if tenants grow.
  return rows
    .map((row) => ({ row, key: randomInt(SHUFFLE_RANGE) }))
    .sort((a, b) => a.key - b.key)
    .slice(0, take)
    .map(({ row }) => ({ id: row.id, contactName: row.contact.name }));
}

async function messagesOf(tx: Tx, conversationId: string, range: TimeRange) {
  const rows = await tx.message.findMany({
    where: {
      conversationId,
      imported: false,
      redactedAt: null,
      deletedAt: null,
      text: { not: null },
      createdAt: { lt: range.end },
    },
    orderBy: { createdAt: 'desc' },
    take: QUALITY_REVIEW_LIMITS.messagesPerConversation,
    select: { author: true, text: true },
  });
  return rows.toReversed().map((row) => ({ author: row.author, text: row.text ?? '' }));
}

async function planOf(tx: Tx, tenantId: string, now: Date): Promise<Plan> {
  const { timezone } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const { day, start, end } = localDayRange(now, timezone, YESTERDAY);
  const range = { start, end };
  const reviewDay = new Date(`${day}T00:00:00Z`);
  const done = await tx.qualityReview.aggregate({
    where: { reviewDay },
    _count: true,
    _sum: { neurons: true },
  });
  const spent = { reviews: done._count, neurons: done._sum.neurons ?? NO_NEURONS };
  const left = Math.max(0, QUALITY_REVIEW_LIMITS.conversationsPerDay - spent.reviews);
  const picked = await candidates(tx, { range, reviewDay, take: left });
  const conversations = [];
  for (const item of picked)
    conversations.push({ ...item, messages: await messagesOf(tx, item.id, range) });
  const context = await loadTenantContext(tx, tenantId);
  return {
    facts: profileFacts(context.profile),
    names: context.personalNames,
    reviewDay,
    spent,
    conversations,
  };
}

export interface ReviewDeps {
  db: Db;
  chat: Chat;
  log: ReviewLog;
  examples?: readonly JudgeExample[];
}

/** Grades one tenant's previous local day; returns how many conversations were graded. */
export async function reviewTenantDay(
  deps: ReviewDeps,
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<number> {
  const { db, chat, log, examples = [] } = deps;
  const plan = await db.withTenant(tenantId, (tx) => planOf(tx, tenantId, now));
  const spent = { ...plan.spent };
  let graded = 0;
  for (const conversation of plan.conversations) {
    if (!reviewFits(spent)) break;
    const names = [...plan.names, conversation.contactName ?? ''].filter(Boolean);
    const lines = reviewLines(conversation.messages, names);
    try {
      const result = await reviewConversation(chat, { facts: plan.facts, lines }, examples);
      spent.reviews += 1;
      spent.neurons += result.neurons;
      await db.withTenant(tenantId, (tx) =>
        tx.qualityReview.create({
          data: { tenantId, conversationId: conversation.id, reviewDay: plan.reviewDay, ...result },
        }),
      );
      graded += 1;
    } catch (error) {
      // Ids and the error name only: provider errors may carry the conversation text.
      log({ tenantId, error: error instanceof Error ? error.name : UNKNOWN }, REVIEW_FAILED);
      // A failed call may still have cost Neurons: count the worst case against the cap.
      spent.neurons += QUALITY_REVIEW_LIMITS.neuronsPerReview;
    }
  }
  return graded;
}

/** The tenants whose owner-operator turned the review on. */
export async function reviewTenants(db: Db): Promise<string[]> {
  const rows = await db.client.tenant.findMany({
    where: { qualityReviewEnabled: true, dataDeletedAt: null },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}
