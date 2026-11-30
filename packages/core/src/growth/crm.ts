// H-58 (spec 10, "Clientes"): the owner's own tags and private note on a client. Administrative
// only: never health data, never read by the model, a report or a log.

export const CRM_MAX_TAGS = 10;
export const CRM_TAG_MAX_LENGTH = 30;
export const CRM_NOTES_MAX_LENGTH = 2000;

const WHITESPACE = /\s+/g;
const SINGLE_SPACE = ' ';

/**
 * Trims and collapses spaces, drops empties, and keeps one spelling of each tag (the first typed,
 * compared without case): "VIP", "vip " and "Vip" are the same tag.
 */
export function normalizeTags(raw: readonly string[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const text of raw) {
    const tag = text.trim().replace(WHITESPACE, SINGLE_SPACE);
    const key = tag.toLowerCase();
    if (tag.length === 0 || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

/** Same tag for the filter: tags match without case. */
export const sameTag = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
