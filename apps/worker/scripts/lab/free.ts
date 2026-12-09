import {
  devModelResolver,
  gatewayModelResolver,
  GROQ_DEV_ROUTES,
  routeTable,
  type AiEnv,
} from '@app/ai';
import type { RouteTable } from '@app/ai/lab';

// `pnpm eval:fidelity --free` (owner, 09/12/2026): a zero-cost smoke test of the live harness.
// The assistant and the judge run on the Groq free tier (GROQ_DEV_ROUTES) and Jev is left out.
// It checks the wiring end to end; it does not measure the production candidates (H-147).
const FREE_PROVIDER = 'groq';

/** Turns the environment into the free one: Groq routes, no Jev (a paid key). */
export function useFreeTier(env: Record<string, string | undefined>): void {
  env.AI_DEV_PROVIDER = FREE_PROVIDER;
  delete env.TYPESAFE_API_KEY;
}

const isFree = (env: AiEnv) => env.AI_DEV_PROVIDER !== undefined;

export const labRoutes = (env: AiEnv): RouteTable =>
  isFree(env) ? GROQ_DEV_ROUTES : routeTable(env.AI_ROUTES);

type ModelResolver = ReturnType<typeof gatewayModelResolver>;

export const labResolver = (env: AiEnv): ModelResolver =>
  isFree(env) ? devModelResolver(env, false) : gatewayModelResolver(env);
