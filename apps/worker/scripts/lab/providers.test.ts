import type { Chat } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import {
  ChatProvider,
  countGemini,
  GEMINI_PATIENT,
  primaryModel,
  resolveProvider,
  withFallback,
  type ChatSource,
} from './providers.ts';

// H-85: patient and judge on Gemini or Workers AI; one switch on quota, then the batch stops.

const GEMINI_429 = 'Gemini API 429 Resource has been exhausted';
const WORKERS_429 = 'Workers AI 429 you have used up your daily free allocation';
const reply = (text: string) => ({ text, usage: { input: 1, output: 1 } });
const request = { system: 's', prompt: 'p' };

function source(model: string, answers: (string | Error)[]): ChatSource & { calls: number } {
  const state = { model, calls: 0, chat: (() => Promise.reject(new Error('unset'))) as Chat };
  state.chat = () => {
    const answer = answers[state.calls] ?? answers.at(-1) ?? '';
    state.calls += 1;
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(reply(answer));
  };
  return state;
}

describe('lab providers', () => {
  it('auto picks Gemini only when its key is set', () => {
    expect(resolveProvider(ChatProvider.auto, { GEMINI_API_KEY: 'k' })).toBe(ChatProvider.gemini);
    expect(resolveProvider(ChatProvider.auto, {})).toBe(ChatProvider.workersAi);
    expect(resolveProvider(ChatProvider.workersAi, { GEMINI_API_KEY: 'k' })).toBe(
      ChatProvider.workersAi,
    );
    const role = { provider: ChatProvider.auto, gemini: GEMINI_PATIENT, workersAi: '@cf/x' };
    expect(primaryModel(role, { GEMINI_API_KEY: 'k' })).toBe(GEMINI_PATIENT);
    expect(primaryModel(role, {})).toBe('@cf/x');
  });

  it('falls back to the other provider once on quota, and stays there', async () => {
    const gemini = source(GEMINI_PATIENT, [new Error(GEMINI_429)]);
    const workers = source('@cf/x', ['oi', 'de novo']);
    const chat = withFallback(gemini, workers);
    expect((await chat.chat(request)).text).toBe('oi');
    expect(chat.model).toBe('@cf/x');
    expect((await chat.chat(request)).text).toBe('de novo');
    expect(gemini.calls).toBe(1);
  });

  it('a quota error on the fallback stops (surfaces), no ping-pong', async () => {
    const gemini = source(GEMINI_PATIENT, [new Error(GEMINI_429)]);
    const workers = source('@cf/x', [new Error(WORKERS_429)]);
    const chat = withFallback(gemini, workers);
    await expect(chat.chat(request)).rejects.toThrow(WORKERS_429);
    await expect(chat.chat(request)).rejects.toThrow(WORKERS_429);
    expect(gemini.calls).toBe(1);
  });

  it('other errors do not switch, and no fallback means the quota error surfaces', async () => {
    const broken = source(GEMINI_PATIENT, [new Error('Gemini API 500')]);
    const workers = source('@cf/x', ['oi']);
    await expect(withFallback(broken, workers).chat(request)).rejects.toThrow('500');
    expect(workers.calls).toBe(0);
    const alone = withFallback(source(GEMINI_PATIENT, [new Error(GEMINI_429)]), null);
    await expect(alone.chat(request)).rejects.toThrow(GEMINI_429);
  });

  it('counts Gemini requests per day and refuses past the cap as a quota error', async () => {
    let today = 0;
    const counter = { today: () => today, add: () => (today += 1) };
    const chat = countGemini(
      source(GEMINI_PATIENT, ['oi']).chat,
      { maxGeminiRequests: 2 },
      counter,
    );
    await chat(request);
    await chat(request);
    expect(today).toBe(2);
    await expect(chat(request)).rejects.toThrow(/429/);
    expect(today).toBe(2);
  });
});
