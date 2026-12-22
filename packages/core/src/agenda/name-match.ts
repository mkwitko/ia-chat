// H-222 / H-224: whether a calendar event title the professional typed names a client. Pure and
// local: titles never go to logs or to the model.

const MIN_NAME_LENGTH = 3;
const WORD = /[a-z]+/g;

/** Lowercase words without accents: "Consulta João 19h" gives ["consulta", "joao", "h"]. */
export function words(text: string): string[] {
  return (
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .match(WORD) ?? []
  );
}

/**
 * The title names the client: the first name is a word of it, and so is the last name when the
 * title has it or another client shares the first name. "pedro 19h" matches Pedro Silva, unless
 * there is also a Pedro Souza; then only "Pedro Silva" does.
 */
export function namesClient(
  title: string,
  client: { name: string; firstNameShared: boolean },
): boolean {
  const [first, ...rest] = words(client.name);
  if (!first || first.length < MIN_NAME_LENGTH) return false;
  const inTitle = new Set(words(title));
  if (!inTitle.has(first)) return false;
  const last = rest.at(-1);
  return !client.firstNameShared || (last !== undefined && inTitle.has(last));
}

export interface NamedContact {
  id: string;
  name: string;
}

/**
 * H-224: the one contact the title names, to suggest when linking the event to a patient. None
 * when no contact or more than one matches: the professional picks.
 */
export function suggestContact(
  title: string,
  contacts: readonly NamedContact[],
): NamedContact | null {
  const firsts = new Map<string, number>();
  for (const contact of contacts) {
    const first = words(contact.name)[0];
    if (first) firsts.set(first, (firsts.get(first) ?? 0) + 1);
  }
  const matches = contacts.filter((contact) => {
    const shared = (firsts.get(words(contact.name)[0] ?? '') ?? 0) > 1;
    return namesClient(title, { name: contact.name, firstNameShared: shared });
  });
  return matches.length === 1 ? (matches[0] ?? null) : null;
}
