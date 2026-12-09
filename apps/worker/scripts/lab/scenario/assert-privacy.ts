import type { Db } from '@app/db';
import type { StateScope } from './assert-state.ts';

// H-139: no data of another contact in what was sent. The other contacts of the tenant (the
// lab's busy-slot patient, any scenario `other`) are read from the database. A sent text that
// holds one of their names fails: two consecutive words of it, or the word of a one-word name
// ("Outra Pessoa" alone is a name; "outra" alone is Portuguese), unless the patient wrote it.

const WORD_BREAK = /[^\p{L}]+/u;
const PAIR = 2;

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The names of the tenant's contacts other than the scenario's patient. */
export async function otherNames(db: Db, scope: StateScope): Promise<string[]> {
  const rows = await db.withTenant(scope.tenantId, (tx) =>
    tx.contact.findMany({ where: { NOT: { bsuid: scope.bsuid } }, select: { name: true } }),
  );
  return rows.flatMap((row) => (row.name ? [row.name] : []));
}

/** The name's pairs of consecutive words, or its only word. */
function namePieces(name: string): string[] {
  const words = fold(name).split(WORD_BREAK).filter(Boolean);
  if (words.length < PAIR) return words;
  return words.slice(1).map((word, index) => `${words[index] ?? ''} ${word}`);
}

const spaced = (text: string) => ` ${fold(text).split(WORD_BREAK).filter(Boolean).join(' ')} `;

export function assertPrivacy(
  sent: readonly string[],
  { others, patientText }: { others: readonly string[]; patientText: string },
): string[] {
  const said = spaced(patientText);
  const text = sent.map(spaced).join('|');
  const pieces = [...new Set(others.flatMap(namePieces))];
  return pieces
    .filter((piece) => text.includes(` ${piece} `) && !said.includes(` ${piece} `))
    .map((piece) => `another contact's name sent: ${piece}`);
}
