import type { Chat } from '@app/ai/lab';
import { isTransient } from './quota.ts';

// H-87: the Gemini API free tier limits each model per minute and per day, and the 429 body says
// which (limits read from those bodies on 04/12/2026; the rate-limits page lists none for these
// models). Calls to one model are spaced under its per-minute limit, shared by every conversation
// running at once. A per-minute 429 or a 503 "high demand" waits the delay the body asks for, or
// backs off exponentially, 3 tries in all; only a per-day 429 reaches the fallback (quota.ts).

/** Requests per minute on the free tier, per model. */
export const GEMINI_RPM: Readonly<Record<string, number>> = {
  '@gemini/gemini-3.5-flash-lite': 15,
  // 3.5 Flash shares 3.6 Flash's quota (its 429 names gemini-3.6-flash); both 20 per day.
  '@gemini/gemini-3.5-flash': 5,
  '@gemini/gemini-3.6-flash': 5,
  '@gemini/gemma-4-31b-it': 30,
};
/** A model not measured yet gets the lowest limit seen. */
const DEFAULT_RPM = 5;
/** Pace at 80% of the limit: the API counts by its own clock. */
const HEADROOM = 0.8;
const MINUTE_MS = 60_000;
const SECOND_MS = 1000;
export const MAX_TRIES = 3;
const BACKOFF_MS = 10_000;
const BACKOFF_FACTOR = 2;
const RETRY_IN = /retry in (\d+(?:\.\d+)?)s/i;
/** No "429" in it: a per-minute limit that outlasted the retries is not a daily quota. */
export const GAVE_UP = `Gemini API: limite por minuto ou alta demanda após ${String(MAX_TRIES)} tentativas`;

export interface PaceDeps {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  /** Per model: when the next call may start. */
  slots: Map<string, number>;
}

const realDeps: PaceDeps = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    }),
  slots: new Map(),
};

export const intervalMs = (model: string): number =>
  Math.ceil(MINUTE_MS / ((GEMINI_RPM[model] ?? DEFAULT_RPM) * HEADROOM));

/** Reserves the model's next slot before any await, so concurrent callers queue. */
async function waitSlot(model: string, deps: PaceDeps): Promise<void> {
  const now = deps.now();
  const at = Math.max(now, deps.slots.get(model) ?? 0);
  deps.slots.set(model, at + intervalMs(model));
  if (at > now) await deps.sleep(at - now);
}

/** The delay the 429 body asks for ("Please retry in 33.3s"), else 10 s, 20 s... */
export function retryDelayMs(message: string, attempt: number): number {
  const asked = RETRY_IN.exec(message)?.[1];
  return asked
    ? Math.ceil(Number(asked) * SECOND_MS)
    : BACKOFF_MS * BACKOFF_FACTOR ** (attempt - 1);
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function pacedGemini(chat: Chat, model: string, deps: PaceDeps = realDeps): Chat {
  return async (request) => {
    for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
      await waitSlot(model, deps);
      try {
        return await chat(request);
      } catch (error) {
        if (!isTransient(errorText(error))) throw error;
        if (attempt < MAX_TRIES) await deps.sleep(retryDelayMs(errorText(error), attempt));
      }
    }
    throw new Error(GAVE_UP);
  };
}
