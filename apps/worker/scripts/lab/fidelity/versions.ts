import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { PROMPT_DIR, PROMPT_SOURCES } from '../version.ts';

// FID-05 (H-148): what a run measured besides the prompt (version.ts): the rules (the agent's code
// outside the prompt files: validator, claims, tools, guards) and the lab clinic's knowledge base.

const AGENT_DIR = new URL('../../../../../packages/agent/src/', import.meta.url);
const CLINIC_FILES = [
  new URL('../clinic.ts', import.meta.url),
  new URL('../seed-cell.ts', import.meta.url),
];
const TS = '.ts';
const TEST = '.test.ts';
const HASH = 'sha256';
const HEX = 'hex';
const SHORT = 12;
const PROMPT: ReadonlySet<string> = new Set(PROMPT_SOURCES);

function sourcesIn(dir: URL, skip: ReadonlySet<string> = new Set()): URL[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(TS) && !name.endsWith(TEST) && !skip.has(name))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => new URL(name, dir));
}

function hashOf(files: readonly URL[]): string {
  const hash = createHash(HASH);
  for (const file of files) hash.update(readFileSync(file));
  return hash.digest(HEX).slice(0, SHORT);
}

export const rulesVersion = (): string =>
  hashOf([...sourcesIn(PROMPT_DIR, PROMPT), ...sourcesIn(AGENT_DIR)]);

export const knowledgeVersion = (): string => hashOf(CLINIC_FILES);
