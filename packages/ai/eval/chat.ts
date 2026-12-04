import { generateText } from 'ai';
import * as z from 'zod';
import { Provider, type ModelRef } from '../src/models.ts';
import { NO_RETENTION, type ModelResolver } from '../src/providers.ts';

// H-72: the judge and the simulated patient run on Cloudflare Workers AI (free daily allocation)
// or, when asked, on a paid gateway model. A model id starting with "@cf/" is Workers AI; any
// "provider/model" goes through the Vercel AI Gateway. The assistant side never comes here.

export interface ChatUsage {
  input: number;
  output: number;
}

export interface ChatRequest {
  system: string;
  prompt: string;
  /** Ask for a JSON object (the judge). */
  json?: boolean;
}

export type Chat = (request: ChatRequest) => Promise<{ text: string; usage: ChatUsage }>;

export const WORKERS_AI_PREFIX = '@cf/';
export const isWorkersAi = (model: string): boolean => model.startsWith(WORKERS_AI_PREFIX);

export const workersAiEnvSchema = z.object({
  CLOUDFLARE_ACCOUNT_ID: z.string().min(1),
  CLOUDFLARE_AI_TOKEN: z.string().min(1),
});
export type WorkersAiEnv = z.infer<typeof workersAiEnvSchema>;

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }),
});
const errorSchema = z.object({ errors: z.array(z.object({ message: z.string() })).min(1) });
/** Google's error body ([{error}] or {error}): its message says per minute or per day. */
const googleErrorSchema = z.object({ error: z.object({ message: z.string() }) });
const googleErrorsSchema = z.union([googleErrorSchema, z.array(googleErrorSchema).min(1)]);

function errorDetail(body: unknown): string {
  const workers = errorSchema.safeParse(body).data?.errors[0]?.message;
  if (workers) return workers;
  const google = googleErrorsSchema.safeParse(body).data;
  return (Array.isArray(google) ? google[0]?.error.message : google?.error.message) ?? '';
}
const LOW_TEMPERATURE = 0.2;
/** A free tier under high demand can hold a request for minutes: give up and let the caller retry. */
const CALL_TIMEOUT_MS = 90_000;
const JSON_FORMAT = { type: 'json_object' } as const;

export function workersAiUrl(accountId: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`;
}

/** OpenAI-compatible endpoint of Workers AI, with a plain fetch and the answer checked by Zod. */
export function workersAiChat(env: WorkersAiEnv, model: string, fetcher = fetch): Chat {
  const endpoint = {
    label: 'Workers AI',
    url: workersAiUrl(env.CLOUDFLARE_ACCOUNT_ID),
    token: env.CLOUDFLARE_AI_TOKEN,
  };
  return openAiCompatibleChat(endpoint, model, fetcher);
}

// H-72: optional second judge on the Gemini API free tier, same OpenAI-compatible shape, only
// when GEMINI_API_KEY is set. "@gemini/<model>" marks it; "google/<model>" stays the paid gateway.
export const GEMINI_PREFIX = '@gemini/';
export const isGeminiFree = (model: string): boolean => model.startsWith(GEMINI_PREFIX);
export const isFreeTier = (model: string): boolean => isWorkersAi(model) || isGeminiFree(model);
export const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
export const geminiEnvSchema = z.object({ GEMINI_API_KEY: z.string().min(1) });

export function geminiChat(apiKey: string, model: string, fetcher = fetch): Chat {
  const endpoint = { label: 'Gemini API', url: GEMINI_URL, token: apiKey };
  return openAiCompatibleChat(endpoint, model.slice(GEMINI_PREFIX.length), fetcher);
}

interface Endpoint {
  label: string;
  url: string;
  token: string;
}

function openAiCompatibleChat(endpoint: Endpoint, model: string, fetcher: typeof fetch): Chat {
  return async ({ system, prompt, json }) => {
    const response = await fetcher(endpoint.url, {
      method: 'POST',
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      headers: {
        authorization: `Bearer ${endpoint.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: LOW_TEMPERATURE,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
        ...(json ? { response_format: JSON_FORMAT } : {}),
      }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = errorDetail(body);
      throw new Error(`${endpoint.label} ${String(response.status)} ${detail}`.trim());
    }
    const parsed = completionSchema.parse(body);
    return {
      text: parsed.choices[0]?.message.content ?? '',
      usage: { input: parsed.usage.prompt_tokens, output: parsed.usage.completion_tokens },
    };
  };
}

export function gatewayChat(resolver: ModelResolver, model: ModelRef): Chat {
  return async ({ system, prompt }) => {
    const result = await generateText({
      model: resolver.language(model),
      instructions: system,
      prompt,
      maxRetries: 2,
      providerOptions: { gateway: NO_RETENTION },
    });
    return {
      text: result.text,
      usage: { input: result.usage.inputTokens ?? 0, output: result.usage.outputTokens ?? 0 },
    };
  };
}

const providerSchema = z.enum(Object.values(Provider));

/** "provider/model" → ModelRef, refusing an unknown provider. */
export function parseModelRef(id: string): ModelRef {
  const [provider, ...rest] = id.split('/');
  const model = rest.join('/');
  if (!model) throw new Error(`model "${id}" must be "provider/model" or "@cf/..."`);
  return { provider: providerSchema.parse(provider), model };
}

export function chatFor(
  model: string,
  deps: { env: NodeJS.ProcessEnv; resolver: () => ModelResolver },
): Chat {
  if (isWorkersAi(model)) return workersAiChat(workersAiEnvSchema.parse(deps.env), model);
  if (isGeminiFree(model)) return geminiChat(geminiEnvSchema.parse(deps.env).GEMINI_API_KEY, model);
  return gatewayChat(deps.resolver(), parseModelRef(model));
}
