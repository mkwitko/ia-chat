import { routeTable } from '@app/ai';
import { ALL_PERSONAS, DEFAULT_JUDGE, DEFAULT_PATIENT } from '@app/ai/lab';
import type { Db } from '@app/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { behaviorPatient } from './behavior.ts';
import { liveWiring } from './live.ts';
import { ChatProvider, GEMINI_JUDGE, GEMINI_PATIENT } from './providers.ts';
import { BEHAVIOR_SCRIPTS } from './seed-behavior.ts';
import { createTape, TapeMode } from './tape.ts';
import { jobWiring } from './wiring.ts';

// H-93: `--patient-provider workers-ai --judge-provider workers-ai` once died on "Gemini API 429":
// on a Workers AI daily 429 the patient fell back to Gemini. An explicit flag is authoritative on
// every call path (patient, behavioral wording, bug hunter, judge); its 429 names the provider.

const NO_DB = {} as Db;
const GEMINI_HOST = 'generativelanguage.googleapis.com';
const WORKERS_429 = { errors: [{ message: 'you have used up your daily free allocation' }] };
const ENV = {
  VERCEL_API_KEY: 'v',
  GEMINI_API_KEY: 'g',
  CLOUDFLARE_ACCOUNT_ID: 'a',
  CLOUDFLARE_AI_TOKEN: 't',
};
const NAMED = /provedor escolhido \(workers-ai\).*429/s;
const request = { system: 's', prompt: 'p' };
const role = (gemini: string, workersAi: string) => ({
  provider: ChatProvider.workersAi,
  gemini,
  workersAi,
});

function wired() {
  const urls: string[] = [];
  vi.stubGlobal('fetch', (url: string) => {
    urls.push(url);
    return Promise.resolve(Response.json(WORKERS_429, { status: 429 }));
  });
  const { wiring } = liveWiring({
    db: NO_DB,
    env: ENV,
    routes: routeTable(),
    patient: role(GEMINI_PATIENT, DEFAULT_PATIENT),
    judge: role(GEMINI_JUDGE, DEFAULT_JUDGE),
    jev: false,
    maxUsd: 1,
    maxNeurons: 1,
    maxGeminiRequests: 1,
  });
  const job = jobWiring(wiring, createTape(TapeMode.record));
  const geminiCalls = () => urls.filter((url) => url.includes(GEMINI_HOST)).length;
  return { wiring, job, urls, geminiCalls };
}

function persona() {
  const [first] = ALL_PERSONAS;
  if (!first) throw new Error('no persona');
  return first;
}

afterEach(() => vi.unstubAllGlobals());

describe('explicit lab providers', () => {
  it('start on the chosen provider even with GEMINI_API_KEY set', () => {
    const { wiring } = wired();
    expect(wiring.live?.patient.model).toBe(DEFAULT_PATIENT);
    expect(wiring.live?.judge.model).toBe(DEFAULT_JUDGE);
  });

  it('patient (and the bug hunter, which plays through it): no Gemini on a daily 429', async () => {
    const { job, urls, geminiCalls } = wired();
    await expect(job.patient(persona(), [])).rejects.toThrow(NAMED);
    expect(urls).toHaveLength(1);
    expect(geminiCalls()).toBe(0);
  });

  it('behavioral wording: no Gemini on a daily 429', async () => {
    const { job, geminiCalls } = wired();
    await expect(job.patientChat(request)).rejects.toThrow(NAMED);
    // The first script's second step (its first turn after the opening) is reworded.
    const [script] = BEHAVIOR_SCRIPTS;
    if (!script?.steps[1]?.brief) throw new Error('first script must start with a worded step');
    const actor = behaviorPatient(script, { chat: job.patientChat, db: NO_DB });
    await expect(actor.turn(persona(), [])).rejects.toThrow(NAMED);
    expect(geminiCalls()).toBe(0);
  });

  it('judge: no Gemini on a daily 429', async () => {
    const { job, geminiCalls } = wired();
    await expect(job.judge(request)).rejects.toThrow(NAMED);
    expect(geminiCalls()).toBe(0);
  });
});
