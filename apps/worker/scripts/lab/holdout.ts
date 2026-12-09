import { Speaker } from '@app/ai/lab';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { GoldItem } from './gold-set.ts';
import { PROMPT_DIR, PROMPT_SOURCES } from './version.ts';

// H-137 (FID-01): the holdout's guard, run by CI (holdout.test.ts). The checksum covers each
// item's id and judge input, so moving an item in or out or editing a conversation fails, while
// the owner's labels can still be added. Changing it takes an owner decision in the README.
// No stretch of a holdout conversation may appear where tuning happens: the prompt's sources,
// the judge's examples and the owner criteria.

export const HOLDOUT_SUM_FILE = new URL('./gold/holdout.sha256', import.meta.url).pathname;
const HASH = 'sha256';
const HEX = 'hex';
/** A stretch is this many words in a row: long enough that a match is a copy, not a phrase. */
const SNIPPET_WORDS = 8;
const NOT_WORD = /[^\p{L}\p{N}]+/gu;
const SPACE = ' ';

const EVAL_DIR = new URL('../../../../packages/ai/eval/', import.meta.url);
const GUARDED_EVAL_FILES = ['data/judge-examples.json', 'owner-criteria.ts'] as const;

export function holdoutChecksum(items: readonly GoldItem[]): string {
  const frozen = items.map(({ id, input }) => ({ id, input }));
  return createHash(HASH).update(JSON.stringify(frozen)).digest(HEX);
}

const normalize = (text: string): string => text.toLowerCase().replace(NOT_WORD, SPACE).trim();

function snippets(text: string): string[] {
  const words = normalize(text).split(SPACE).filter(Boolean);
  const count = words.length - SNIPPET_WORDS + 1;
  return Array.from({ length: Math.max(0, count) }, (_, start) =>
    words.slice(start, start + SNIPPET_WORDS).join(SPACE),
  );
}

/**
 * Stretches of the holdout's patient and clinic lines found in any of the sources. A stretch that
 * is also in the item's own facts is the configuration quoted back (the reply asking "o que está
 * incomodando e há quanto tempo", as the prompt tells it to), not holdout text: it does not count.
 */
export function leakedSnippets(items: readonly GoldItem[], sources: readonly string[]): string[] {
  const haystack = sources.map(normalize).join(SPACE);
  const leaked = items.flatMap((item) => {
    const own = normalize(item.input.facts);
    const spoken = item.input.lines.filter((line) => line.speaker !== Speaker.tool);
    return spoken
      .flatMap((line) => snippets(line.text))
      .filter((s) => haystack.includes(s) && !own.includes(s));
  });
  return [...new Set(leaked)];
}

/** The texts the holdout must never reach. */
export function guardedSources(): string[] {
  const prompt = PROMPT_SOURCES.map((name) => new URL(name, PROMPT_DIR));
  const evalFiles = GUARDED_EVAL_FILES.map((name) => new URL(name, EVAL_DIR));
  return [...prompt, ...evalFiles].map((url) => readFileSync(url, 'utf8'));
}
