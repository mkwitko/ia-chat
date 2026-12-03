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
const LOW_TEMPERATURE = 0.2;
const JSON_FORMAT = { type: 'json_object' } as const;

export function workersAiUrl(accountId: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1/chat/completions`;
}

/** OpenAI-compatible endpoint of Workers AI, with a plain fetch and the answer checked by Zod. */
export function workersAiChat(env: WorkersAiEnv, model: string, fetcher = fetch): Chat {
  return async ({ system, prompt, json }) => {
    const response = await fetcher(workersAiUrl(env.CLOUDFLARE_ACCOUNT_ID), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.CLOUDFLARE_AI_TOKEN}`,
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
      const detail = errorSchema.safeParse(body).data?.errors[0]?.message ?? '';
      throw new Error(`Workers AI ${String(response.status)} ${detail}`.trim());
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
  return gatewayChat(deps.resolver(), parseModelRef(model));
}
