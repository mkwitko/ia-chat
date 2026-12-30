import { timesIn } from '@app/ai';
import { MessageAuthor } from '@app/db';
import { saidLine } from './said-when.ts';
import type { ToolContext } from './tools.ts';

// H-263: a visit agreed with the professional in the chat is in no table. The rule already sent the
// model to look for it in the history, and one time in three it bothered the professional instead
// (live run, 26/12/2026). The tool brings the words with a time in them.

const RECENT_MS = 1_209_600_000;
const READ = 40;
const KEPT = 3;

/** The professional's latest messages here that name a clock time, oldest first. */
export async function saidByProfessional(context: ToolContext): Promise<string[]> {
  const { db, tenantId, conversationId, now, timezone } = context;
  const rows = await db.withTenant(tenantId, (tx) =>
    tx.message.findMany({
      where: {
        conversationId,
        author: MessageAuthor.human,
        text: { not: null },
        redactedAt: null,
        deletedAt: null,
        createdAt: { gte: new Date(now.getTime() - RECENT_MS) },
      },
      orderBy: { createdAt: 'desc' },
      take: READ,
      select: { text: true, createdAt: true },
    }),
  );
  return (
    rows
      .filter(({ text }) => timesIn(text ?? '').length > 0)
      .slice(0, KEPT)
      // H-302: "amanhã às 13h" means nothing without the day it was said.
      .map(({ text, createdAt }) => saidLine(text ?? '', createdAt, { now, timezone }))
      .toReversed()
  );
}
