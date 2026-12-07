import type { Chat } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { GAVE_UP, intervalMs, MAX_TRIES, pacedGemini, retryDelayMs } from './gemini-pace.ts';
import { GEMINI_PATIENT, withFallback } from './providers.ts';

const GEMINI_JUDGE = '@gemini/gemini-3.1-flash-lite';
import { isQuotaError, isTransient } from './quota.ts';

// H-87: Gemini paced under each model's per-minute limit; a per-minute 429 retried, only the
// daily one switches provider. Bodies as the API sent them on 04/12/2026 (shortened).

const PER_MINUTE =
  'Gemini API 429 You exceeded your current quota.\n* Quota exceeded for metric: generate_content_free_tier_requests, limit: 15, model: gemini-3.5-flash-lite, description: Generate content requests per minute limit exceeded on Free Tier.\nPlease retry in 33.32s.';
const PER_DAY =
  'Gemini API 429 You exceeded your current quota.\n* limit: 20, model: gemini-3.6-flash, description: Generate content requests per day limit exceeded on Free Tier.\nPlease retry in 56948s.';
const reply = { text: 'oi', usage: { input: 1, output: 1 } };
const request = { system: 's', prompt: 'p' };

function fakeClock() {
  const state = { now: 0, slept: [] as number[] };
  const deps = {
    now: () => state.now,
    sleep: (ms: number) => {
      // Time stands still: every caller in Promise.all starts at the same instant.
      state.slept.push(ms);
      return Promise.resolve();
    },
    slots: new Map<string, number>(),
  };
  return { state, deps };
}

function scripted(answers: (Error | null)[]): Chat & { calls: number[] } {
  const calls: number[] = [];
  const chat = () => {
    const answer = answers[calls.length] ?? null;
    calls.push(calls.length);
    return answer ? Promise.reject(answer) : Promise.resolve(reply);
  };
  return Object.assign(chat, { calls });
}

describe('Gemini pacing', () => {
  it('tells a per-minute 429 from the daily one', () => {
    expect(isQuotaError(PER_MINUTE)).toBe(false);
    expect(isQuotaError(PER_DAY)).toBe(true);
    expect(isQuotaError('Workers AI 429 daily free allocation')).toBe(true);
    expect(isTransient('The operation was aborted due to timeout')).toBe(true);
    expect(isTransient('TypeError: fetch failed')).toBe(true);
  });

  it('spaces concurrent calls to one model under its per-minute limit', async () => {
    const { state, deps } = fakeClock();
    const chat = pacedGemini(scripted([]), GEMINI_PATIENT, deps);
    await Promise.all([chat(request), chat(request), chat(request)]);
    const gap = intervalMs(GEMINI_PATIENT);
    expect(gap).toBeGreaterThanOrEqual(60_000 / 15);
    expect(state.slept).toEqual([gap, 2 * gap]);
    expect(intervalMs(GEMINI_JUDGE)).toBeGreaterThanOrEqual(60_000 / 5);
  });

  it('retries a per-minute 429 after the delay it asks for', async () => {
    const { state, deps } = fakeClock();
    const inner = scripted([new Error(PER_MINUTE), new Error('Gemini API 503 high demand')]);
    expect(await pacedGemini(inner, GEMINI_PATIENT, deps)(request)).toEqual(reply);
    expect(inner.calls).toHaveLength(3);
    expect(state.slept).toContain(33_320);
    expect(retryDelayMs('Gemini API 503', 2)).toBe(20_000);
  });

  it(`gives up after ${String(MAX_TRIES)} tries without calling it a daily quota`, async () => {
    const { deps } = fakeClock();
    const inner = scripted([new Error(PER_MINUTE), new Error(PER_MINUTE), new Error(PER_MINUTE)]);
    const error = await pacedGemini(inner, GEMINI_PATIENT, deps)(request).catch((e: unknown) => e);
    expect(error).toEqual(new Error(GAVE_UP));
    expect(isQuotaError(GAVE_UP)).toBe(false);
  });

  it('passes the daily 429 at once, and only it switches provider', async () => {
    const { deps } = fakeClock();
    const daily = scripted([new Error(PER_DAY)]);
    const gemini = { model: GEMINI_JUDGE, chat: pacedGemini(daily, GEMINI_JUDGE, deps) };
    const workers = { model: '@cf/x', chat: scripted([]) };
    const source = withFallback(gemini, workers);
    expect(await source.chat(request)).toEqual(reply);
    expect(daily.calls).toHaveLength(1);
    expect(source.model).toBe('@cf/x');
  });
});
