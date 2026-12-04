import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { LabRecord } from './job.ts';

// H-85: provider quota and credit. A conversation that met an exhausted quota (Workers AI 429
// "daily free allocation", Gemini API 429, gateway out of credit) proves nothing: it is not
// recorded, not saved as a fixture, and the batch stops at once with a non-zero exit. Neurons are
// counted per UTC day across runs, so several runs on the same day cannot pass --max-neurons;
// Gemini API requests the same way, per Pacific day (--max-gemini-requests).

/** HTTP 429 or the provider's words for an exhausted allocation or balance. */
const QUOTA = /\b429\b|daily free allocation|insufficient (?:funds|credits?|balance)/i;
const DATA_DIR = new URL('./data/', import.meta.url).pathname;
const DAY_CHARS = 10; // 2026-12-04 (the free allocation resets at 00:00 UTC)
const NEURONS = 'neurons';
const GEMINI = 'gemini-requests';
const PACIFIC = 'America/Los_Angeles';
const ISO_DATE = 'en-CA'; // YYYY-MM-DD
const NEW_LINE = '\n';

/**
 * Gemini's per-minute 429, its 503 "high demand", a timed-out call and (H-92, batch 3 crashed a
 * conversation on it) a dropped connection, Node's "fetch failed": wait and retry.
 */
const TRANSIENT = /\b429\b.*per minute|\b503\b|aborted due to timeout|fetch failed/is;
export const isTransient = (message: string): boolean => TRANSIENT.test(message);

/** A per-minute limit is not an exhausted quota: only the daily one switches or stops. */
export const isQuotaError = (message: string): boolean =>
  QUOTA.test(message) && !isTransient(message);

/** The run hit a quota: the crash, or the judge's own error. */
export function quotaMessage(record: LabRecord): string | null {
  const texts = [record.error?.message ?? '', ...record.findings.map((item) => item.detail)];
  return texts.find(isQuotaError) ?? null;
}

const dayFile = (kind: string, day: string) => `${DATA_DIR}${kind}-${day}.local.log`;
const utcDay = (at: Date) => at.toISOString().slice(0, DAY_CHARS);
/** The Gemini API's requests per day reset at midnight Pacific time (its rate-limits page). */
const pacificDay = (at: Date) => at.toLocaleDateString(ISO_DATE, { timeZone: PACIFIC });

function sumOf(file: string): number {
  if (!existsSync(file)) return 0;
  return readFileSync(file, 'utf8')
    .split(NEW_LINE)
    .filter((line) => line.trim())
    .reduce((sum, line) => sum + Number(line), 0);
}

/** One line per entry: concurrent runs never overwrite each other. */
function append(file: string, amount: number): void {
  if (!amount) return;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${String(amount)}${NEW_LINE}`);
}

/** Neurons all lab runs spent today (UTC), from the day's log. */
export function neuronsToday(at = new Date(), file = dayFile(NEURONS, utcDay(at))): number {
  return sumOf(file);
}

/** Appended per conversation. */
export function addNeurons(
  neurons: number,
  at = new Date(),
  file = dayFile(NEURONS, utcDay(at)),
): void {
  append(file, neurons);
}

/** Gemini API requests all lab runs made today (Pacific day), counted like the Neurons. */
export function geminiRequestsToday(at = new Date(), file = dayFile(GEMINI, pacificDay(at))) {
  return sumOf(file);
}

export function addGeminiRequest(at = new Date(), file = dayFile(GEMINI, pacificDay(at))): void {
  append(file, 1);
}
