import { isKnownClient, MessageAuthor, type Tx } from '@app/db';

// H-308 (pilot, 31/12/2026): the professional wrote to a mechanic and to a shop from this number,
// and the assistant answered them as if they were clients. Who the professional called first, and
// is no client yet, stays with the professional when the pause ends.

/** After this, whoever writes again is starting a new subject and gets the assistant. */
const WINDOW_MS = 604_800_000; // 7 days

export async function startedByProfessional(
  tx: Tx,
  { id, contactId }: { id: string; contactId: string },
  now: Date,
): Promise<boolean> {
  const first = await tx.message.findFirst({
    where: { conversationId: id },
    orderBy: { createdAt: 'asc' },
    select: { author: true, imported: true, createdAt: true },
  });
  // Imported history is cut anywhere: its first line says nothing about who called whom.
  if (first?.author !== MessageAuthor.human || first.imported) return false;
  if (now.getTime() - first.createdAt.getTime() > WINDOW_MS) return false;
  return !(await isKnownClient(tx, contactId));
}
