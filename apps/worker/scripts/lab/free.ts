import {
  devModelResolver,
  gatewayModelResolver,
  GROQ_DEV_ROUTES,
  routeTable,
  type AiEnv,
} from '@app/ai';
import type { RouteTable } from '@app/ai/lab';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  APICallError,
  wrapLanguageModel,
  type LanguageModel,
  type LanguageModelMiddleware,
} from 'ai';

// `pnpm eval:fidelity --free` (owner, 09/12/2026): a zero-cost smoke test of the live harness.
// The assistant and the judge run on the Groq free tier (GROQ_DEV_ROUTES) and Jev is left out.
// It checks the wiring end to end; it does not measure the production candidates (H-147).

// Set only by `--free`: a developer's .env may hold AI_DEV_PROVIDER=groq, and every other lab run
// (the paid judge, the measured run) must use the production routes (H-147), never Groq.
let freeTier = false;

/** Free: Groq routes, no Jev (a paid key). */
export function useFreeTier(env: Record<string, string | undefined>): void {
  freeTier = true;
  delete env.TYPESAFE_API_KEY;
}

const isFree = () => freeTier;

export const labRoutes = (env: AiEnv): RouteTable =>
  isFree() ? GROQ_DEV_ROUTES : routeTable(env.AI_ROUTES);

type ModelResolver = ReturnType<typeof gatewayModelResolver>;
const isModelId = (model: LanguageModel): model is string => typeof model === MODEL_ID;

export function labResolver(env: AiEnv): ModelResolver {
  if (!isFree()) return gatewayModelResolver(env);
  const dev = devModelResolver(env, false);
  return {
    ...dev,
    language: (ref) => {
      const model = dev.language(ref);
      return isModelId(model) ? model : wrapLanguageModel({ model, middleware: PACED });
    },
  };
}

// The Groq free tier allows 8k tokens per minute and one turn's prompt is ~6k: a 429 waits the
// retry-after it names, up to MAX_TRIES. ponytail: serial waits, a token bucket if it is too slow.
const TOO_MANY = 429;
/** A LanguageModel given as its gateway id string has nothing to wrap. */
const MODEL_ID = 'string';
const MAX_TRIES = 6;
const SECOND_MS = 1000;
const DEFAULT_WAIT_S = 60;
const RETRY_AFTER = 'retry-after';

const waitSeconds = (error: unknown): number | null => {
  if (!APICallError.isInstance(error) || error.statusCode !== TOO_MANY) return null;
  return Number(error.responseHeaders?.[RETRY_AFTER] ?? DEFAULT_WAIT_S) + 1;
};

const PACED: LanguageModelMiddleware = {
  wrapGenerate: async ({ doGenerate }) => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await doGenerate();
      } catch (error) {
        const wait = waitSeconds(error);
        if (wait === null || attempt >= MAX_TRIES) throw error;
        await sleep(wait * SECOND_MS);
      }
    }
  },
};
