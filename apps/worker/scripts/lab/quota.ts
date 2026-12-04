import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { LabRecord } from './job.ts';

// H-85: provider quota and credit. A conversation that met an exhausted quota (Workers AI 429
// "daily free allocation", gateway out of credit) proves nothing: it is not recorded, not
// saved as a fixture, and the batch stops at once with a non-zero exit. Neurons are counted
// per UTC day across runs, so several runs on the same day cannot pass --max-neurons.

/** HTTP 429 or the provider's words for an exhausted allocation or balance. */
const QUOTA = /\b429\b|daily free allocation|insufficient (?:funds|credits?|balance)/i;
const DATA_DIR = new URL('./data/', import.meta.url).pathname;
const DAY_CHARS = 10; // 2026-12-04 (the free allocation resets at 00:00 UTC)

export const isQuotaError = (message: string): boolean => QUOTA.test(message);

/** The run hit a quota: the crash, or the judge's own error. */
export function quotaMessage(record: LabRecord): string | null {
  const texts = [record.error?.message ?? '', ...record.findings.map((item) => item.detail)];
  return texts.find(isQuotaError) ?? null;
}

const dayFile = (at: Date) =>
  `${DATA_DIR}neurons-${at.toISOString().slice(0, DAY_CHARS)}.local.log`;

/** Neurons all lab runs spent today (UTC), from the day's log. */
export function neuronsToday(at = new Date(), file = dayFile(at)): number {
  if (!existsSync(file)) return 0;
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim())
    .reduce((sum, line) => sum + Number(line), 0);
}

/** Appended per conversation (one line each): concurrent runs never overwrite each other. */
export function addNeurons(neurons: number, at = new Date(), file = dayFile(at)): void {
  if (!neurons) return;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${String(neurons)}\n`);
}
