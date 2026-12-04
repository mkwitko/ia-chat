import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { geminiChat, parseModelRef, workersAiChat, workersAiUrl } from './chat.ts';
import { DEFAULT_PATIENT } from './cost.ts';

const env = { CLOUDFLARE_ACCOUNT_ID: 'acc', CLOUDFLARE_AI_TOKEN: 'fake-token' };

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: url instanceof Request ? url.url : url.toString(), init: init ?? {} });
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  return { calls, fetcher };
}

describe('Workers AI chat', () => {
  it('posts an OpenAI-style request and reads text and usage', async () => {
    const { calls, fetcher } = fakeFetch(200, {
      choices: [{ message: { content: 'oi' } }],
      usage: { prompt_tokens: 12, completion_tokens: 3 },
    });
    const reply = await workersAiChat(
      env,
      DEFAULT_PATIENT,
      fetcher,
    )({
      system: 's',
      prompt: 'p',
      json: true,
    });
    expect(reply).toEqual({ text: 'oi', usage: { input: 12, output: 3 } });
    expect(calls[0]?.url).toBe(workersAiUrl('acc'));
    const body: unknown = JSON.parse(z.string().parse(calls[0]?.init.body));
    expect(body).toMatchObject({
      model: DEFAULT_PATIENT,
      response_format: { type: 'json_object' },
    });
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer fake-token');
  });

  it('turns an API error into a short error', async () => {
    const { fetcher } = fakeFetch(429, { errors: [{ message: 'daily free allocation' }] });
    await expect(
      workersAiChat(env, DEFAULT_PATIENT, fetcher)({ system: '', prompt: '' }),
    ).rejects.toThrow('Workers AI 429 daily free allocation');
  });

  it("keeps Google's message, which tells per minute from per day", async () => {
    const message = 'Generate content requests per minute limit exceeded. Please retry in 33s.';
    const { fetcher } = fakeFetch(429, [{ error: { code: 429, message } }]);
    await expect(
      geminiChat('fake-key', '@gemini/m', fetcher)({ system: '', prompt: '' }),
    ).rejects.toThrow(`Gemini API 429 ${message}`);
  });
});

describe('model ids', () => {
  it('reads provider/model and refuses the rest', () => {
    expect(parseModelRef('openai/gpt-6-luna')).toEqual({ provider: 'openai', model: 'gpt-6-luna' });
    expect(() => parseModelRef('luna')).toThrow(/provider\/model/);
    expect(() => parseModelRef('acme/x')).toThrow();
  });
});
