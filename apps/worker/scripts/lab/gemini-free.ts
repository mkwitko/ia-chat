import { APICallError, type LanguageModelMiddleware } from 'ai';
import { setTimeout as sleep } from 'node:timers/promises';
import { MAX_TRIES, retryDelayMs } from './gemini-pace.ts';
import { addGeminiRequest, geminiRequestsToday, isQuotaError, isTransient } from './quota.ts';

// H-195 (owner, 11/12/2026): `--free-gemini` runs the fidelity battery on the Gemini API free
// tier. Limits are the community-reported ones for gemini-3.1-flash-lite, not a contract: change
// them with GEMINI_FREE_RPM and GEMINI_FREE_DAILY_REQUESTS. Calls are spaced under the per-minute
// limit, a per-minute 429 or a 503 waits and retries, and the run stops before the daily cap
// (counted per Pacific day across runs by quota.ts), leaving its records for a resumed run.

export const GEMINI_FREE_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_RPM = 15;
const DEFAULT_DAILY_REQUESTS = 500;
/** One scenario makes ~15 to 40 calls (turns, summaries, the judge): stop with this much room. */
const SCENARIO_RESERVE = 45;
const MINUTE_MS = 60_000;
/** Pace at 80% of the limit: the API counts by its own clock. */
const HEADROOM = 0.8;
const API_NAME = 'Gemini API';

type Env = Record<string, string | undefined>;

export interface FreeLimits {
  model: string;
  rpm: number;
  dailyRequests: number;
}

const positive = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const freeLimits = (env: Env): FreeLimits => ({
  model: env.GEMINI_FREE_MODEL?.trim() ? env.GEMINI_FREE_MODEL.trim() : GEMINI_FREE_MODEL,
  rpm: positive(env.GEMINI_FREE_RPM, DEFAULT_RPM),
  dailyRequests: positive(env.GEMINI_FREE_DAILY_REQUESTS, DEFAULT_DAILY_REQUESTS),
});

export const spacingMs = (rpm: number): number => Math.ceil(MINUTE_MS / (rpm * HEADROOM));

/** When the next call may start, and the next slot after it (one slot per call). */
export function nextSlot(now: number, slotAt: number, spacing: number) {
  const at = Math.max(now, slotAt);
  return { waitMs: at - now, slotAt: at + spacing };
}

/** Why the run must stop before the next scenario, or null: not enough of today's requests left. */
export function stopReason(used: number, { dailyRequests }: FreeLimits): string | null {
  if (used + SCENARIO_RESERVE <= dailyRequests) return null;
  return `limite diário do plano gratuito (${String(used)} de ${String(dailyRequests)} requisições hoje)`;
}

/** A resumed run skips the records already written. */
export const pendingOf = <T>(items: readonly T[], idOf: (item: T) => string, done: Set<string>) =>
  items.filter((item) => !done.has(idOf(item)));

/** What this run asked for, and whether a daily quota error ended it. */
export const run = { requests: 0, quotaHit: false };

let slotAt = 0;

const errorText = (error: unknown): string => {
  if (!APICallError.isInstance(error))
    return error instanceof Error ? error.message : String(error);
  return `${API_NAME} ${String(error.statusCode)} ${error.message}\n${error.responseBody ?? ''}`;
};

async function waitSlot(limits: FreeLimits): Promise<void> {
  const next = nextSlot(Date.now(), slotAt, spacingMs(limits.rpm));
  slotAt = next.slotAt;
  if (next.waitMs > 0) await sleep(next.waitMs);
}

export const paced = (limits: FreeLimits): LanguageModelMiddleware => ({
  wrapGenerate: async ({ doGenerate }) => {
    for (let attempt = 1; ; attempt += 1) {
      await waitSlot(limits);
      addGeminiRequest();
      run.requests += 1;
      try {
        return await doGenerate();
      } catch (error) {
        const text = errorText(error);
        run.quotaHit ||= isQuotaError(text);
        if (!isTransient(text) || attempt >= MAX_TRIES) throw error;
        await sleep(retryDelayMs(text, attempt));
      }
    }
  },
});

/** The report's last lines: it never measures a production candidate (H-147). */
export const freeGeminiLines = (limits: FreeLimits): string[] => [
  `Plano gratuito do Gemini (${limits.model}): não mede os candidatos de produção e não conta para liberação (H-147, H-195).`,
  `Requisições nesta execução: ${String(run.requests)}; hoje: ${String(geminiRequestsToday())} de ${String(limits.dailyRequests)}.`,
];
