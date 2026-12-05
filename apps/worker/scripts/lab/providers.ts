import { chatFor, type Chat, type ModelResolver } from '@app/ai/lab';
import * as z from 'zod';
import { pacedGemini } from './gemini-pace.ts';
import { addGeminiRequest, geminiRequestsToday, isQuotaError } from './quota.ts';

// H-85: the simulated patient and the naturalness judge (never the assistant under test, which
// always runs on the production candidate through the gateway) on a free tier: the Gemini API
// (GEMINI_API_KEY, synthetic data only: the free tier may use it for training) or Cloudflare
// Workers AI. "auto" picks Gemini when its key is set. Gemini calls are paced under each model's
// per-minute limit (gemini-pace.ts). Only under "auto" does the other provider take over once on a
// daily quota error, for the rest of the batch; a quota error there stops the batch (quota.ts).
// An explicit --patient-provider/--judge-provider is authoritative: never swapped, and its quota
// error stops the batch naming it (H-93: a workers-ai run once died on a Gemini 429).

export const ChatProvider = { auto: 'auto', gemini: 'gemini', workersAi: 'workers-ai' } as const;
export type ChatProvider = (typeof ChatProvider)[keyof typeof ChatProvider];
type Concrete = Exclude<ChatProvider, typeof ChatProvider.auto>;
export const chatProviderSchema = z.enum(ChatProvider);

/** Defaults (Gemini models page, 04/12/2026): 3.5 Flash-Lite plays the patient. H-88: 3.1
 * Flash-Lite judges; 3.6 Flash allows 20 requests a day, and on the 40 triaged batch-2
 * conversations 3.1 Flash-Lite flagged all 9 product failures (3.5 Flash-Lite missed 8). */
export const GEMINI_PATIENT = '@gemini/gemini-3.5-flash-lite';
export const GEMINI_JUDGE = '@gemini/gemini-3.1-flash-lite';

/** One role (patient or judge): the provider asked for and the model on each provider. */
export interface RoleChoice {
  provider: ChatProvider;
  gemini: string;
  /** Workers AI ("@cf/...") or, when asked, a paid gateway model. */
  workersAi: string;
}

export interface ChatSource {
  /** The model answering now (it changes when the fallback takes over). */
  readonly model: string;
  chat: Chat;
}

type Env = Record<string, string | undefined>;
const hasGemini = (env: Env) => Boolean(env.GEMINI_API_KEY);
const hasWorkersAi = (env: Env) => Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_AI_TOKEN);

export function resolveProvider(provider: ChatProvider, env: Env): Concrete {
  if (provider !== ChatProvider.auto) return provider;
  return hasGemini(env) ? ChatProvider.gemini : ChatProvider.workersAi;
}

/** The other provider, when its credentials are there. */
function otherProvider(provider: Concrete, env: Env): Concrete | null {
  if (provider === ChatProvider.gemini) return hasWorkersAi(env) ? ChatProvider.workersAi : null;
  return hasGemini(env) ? ChatProvider.gemini : null;
}

const modelOf = (role: RoleChoice, provider: Concrete) =>
  provider === ChatProvider.gemini ? role.gemini : role.workersAi;

/** The model the run starts with (for the estimate). */
export const primaryModel = (role: RoleChoice, env: Env): string =>
  modelOf(role, resolveProvider(role.provider, env));

export interface SourceDeps {
  env: Env;
  resolver: () => ModelResolver;
  maxGeminiRequests: number;
}

export function roleSource(role: RoleChoice, deps: SourceDeps): ChatSource {
  const first = resolveProvider(role.provider, deps.env);
  const make = (provider: Concrete): ChatSource => {
    const model = modelOf(role, provider);
    const chat = chatFor(model, { env: { ...deps.env }, resolver: deps.resolver });
    const counted =
      provider === ChatProvider.gemini ? countGemini(pacedGemini(chat, model), deps) : chat;
    return { model, chat: counted };
  };
  if (role.provider !== ChatProvider.auto) return namingQuota(make(first), first);
  const second = otherProvider(first, deps.env);
  return withFallback(make(first), second && make(second));
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const EXPLICIT_QUOTA = (provider: Concrete) =>
  `cota diária do provedor escolhido (${provider}) esgotada, sem troca de provedor`;

/** An explicitly chosen provider: its daily quota error says which provider it was. */
export function namingQuota(source: ChatSource, provider: Concrete): ChatSource {
  return {
    model: source.model,
    chat: async (request) => {
      try {
        return await source.chat(request);
      } catch (error) {
        if (!isQuotaError(errorText(error))) throw error;
        throw new Error(`${EXPLICIT_QUOTA(provider)}: ${errorText(error)}`, { cause: error });
      }
    },
  };
}

const GEMINI_CAP = (max: number) =>
  `Gemini API 429 (lab: --max-gemini-requests ${String(max)} already used today, Pacific day)`;

/** Each Gemini request counted per day across runs; past the cap it is a quota error. */
export function countGemini(
  chat: Chat,
  { maxGeminiRequests }: Pick<SourceDeps, 'maxGeminiRequests'>,
  counter = { today: geminiRequestsToday, add: addGeminiRequest },
): Chat {
  return async (request) => {
    if (counter.today() >= maxGeminiRequests) throw new Error(GEMINI_CAP(maxGeminiRequests));
    counter.add();
    return chat(request);
  };
}

/** The primary; on a quota error the secondary for good, once. Its own quota error surfaces. */
export function withFallback(primary: ChatSource, secondary: ChatSource | null): ChatSource {
  let active = primary;
  return {
    get model() {
      return active.model;
    },
    chat: async (request) => {
      const current = active;
      try {
        return await current.chat(request);
      } catch (error) {
        if (!secondary || current === secondary || !isQuotaError(errorText(error))) throw error;
        active = secondary;
        return secondary.chat(request);
      }
    },
  };
}
