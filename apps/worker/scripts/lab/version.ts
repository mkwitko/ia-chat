import { Task } from '@app/ai';
import type { RouteTable } from '@app/ai/lab';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// H-85 reproducibility: a tape is only valid for the prompt and the models it was recorded
// with. The version hashes the prompt's source files and the conversation route's models; a
// fixture with another version is stale: replay checks only its code-level invariants
// (replay-check.ts) and `pnpm lab --rerun-stale` records
// it again live. Code outside the prompt (validator, tools, state) is what replay measures, so
// it is left out on purpose.

export const PROMPT_DIR = new URL('../../../../packages/ai/src/agent/', import.meta.url);
export const PROMPT_SOURCES = [
  'prompt.ts',
  'rules.ts',
  'business.ts',
  'details.ts',
  'playbook.ts',
  'reference.ts',
  'judgments.ts',
] as const;
const HASH = 'sha256';
const HEX = 'hex';
const SHORT = 12;

export function promptVersion(routes: RouteTable): string {
  const hash = createHash(HASH);
  for (const name of PROMPT_SOURCES) hash.update(readFileSync(new URL(name, PROMPT_DIR)));
  hash.update(JSON.stringify(routes[Task.conversation]));
  return hash.digest(HEX).slice(0, SHORT);
}
