import { REFERENCE_TOP_CHUNKS, searchTerms } from '@app/core';
import type { Tx } from '@app/db';
import type { ModelMessage } from 'ai';

// H-78: the chunks of the owner's material that best match what the patient just wrote, ranked
// by Postgres full-text search in Portuguese. Runs inside withTenant, so RLS scopes it. The
// prompt fences and caps them (packages/ai `referenceBlock`).

/** The last patient messages carry the question; older ones mostly add noise. */
const PATIENT_TURNS = 2;
const USER_ROLE = 'user' as const;
const SPACE = ' ';

export function patientQuery(history: readonly ModelMessage[]): string {
  return history
    .flatMap((message) =>
      message.role === USER_ROLE && !Array.isArray(message.content) ? [message.content] : [],
    )
    .slice(-PATIENT_TURNS)
    .join(SPACE);
}

export async function loadReference(tx: Tx, text: string): Promise<string[]> {
  const terms = searchTerms(text);
  if (!terms) return [];
  const rows = await tx.$queryRaw<{ text: string }[]>`
    select c.text
    from knowledge_chunks c, to_tsquery('portuguese', ${terms}) q
    where to_tsvector('portuguese', c.text) @@ q
    order by ts_rank_cd(to_tsvector('portuguese', c.text), q) desc, c.created_at, c.position
    limit ${REFERENCE_TOP_CHUNKS}`;
  return rows.map((row) => row.text);
}
