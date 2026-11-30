const NAME_SPLIT = /\s+/;
const TITLE_END = '.';

/** "Ana" from "Ana Souza"; a title stays with the name ("Dr. Marco" from "Dr. Marco Lima"). */
export function firstName(full: string | undefined): string | undefined {
  const [first, second] = (full ?? '').trim().split(NAME_SPLIT);
  if (!first) return undefined;
  return first.endsWith(TITLE_END) && second ? `${first} ${second}` : first;
}
