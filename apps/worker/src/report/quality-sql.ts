import { type Tx, type TimeRange } from '@app/db';

// Counts for the weekly quality summary (H-59). Row security limits every query to the tenant.

/**
 * Conversations where the patient wrote in the period and nobody (assistant or team) answered
 * after the last of those messages. Imported history never counts.
 */
export async function unansweredConversations(tx: Tx, { start, end }: TimeRange): Promise<number> {
  const [row] = await tx.$queryRaw<{ n: number }[]>`
    select count(*)::int as n from (
      select m.conversation_id as id, max(m.created_at) as at from messages m
      where m.direction = 'inbound' and not m.imported
        and m.created_at >= ${start} and m.created_at < ${end}
      group by m.conversation_id) last
    where not exists (select 1 from messages o where o.conversation_id = last.id
      and o.direction = 'outbound' and o.author in ('ai', 'human') and o.created_at > last.at)`;
  return row?.n ?? 0;
}

/** Turns whose answer failed the output checks twice and went to the professional. */
export function validationBlocks(tx: Tx, { start, end }: TimeRange): Promise<number> {
  return tx.turn.count({
    where: { validationBlocked: true, startedAt: { gte: start, lt: end } },
  });
}
