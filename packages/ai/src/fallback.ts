import * as z from 'zod';
import type { ModelRef, Route } from './models.ts';

const REQUEST_TIMEOUT = 408;
const RATE_LIMITED = 429;
const SERVER_ERROR = 500;
const TIMEOUT_ERRORS = new Set(['TimeoutError', 'AbortError']);
const DEFAULT_TIMEOUT_MS = 40_000; // conversation agent timeout, spec 04

export interface FallbackResult<T> {
  value: T;
  model: ModelRef;
  usedFallback: boolean;
  /** From the first attempt on: a fallback includes the time the first model wasted. */
  latencyMs: number;
}

export interface FallbackOptions {
  timeoutMs?: number;
}

type Attempt<T> = (model: ModelRef, signal: AbortSignal) => Promise<T>;

/** Timeout, rate limit and 5xx switch to the fallback model, once. Client errors surface. */
export async function withFallback<T>(
  route: Route,
  attempt: Attempt<T>,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: FallbackOptions = {},
): Promise<FallbackResult<T>> {
  const start = performance.now();
  const latencyMs = () => Math.round(performance.now() - start);
  try {
    const value = await attempt(route.primary, AbortSignal.timeout(timeoutMs));
    return { value, model: route.primary, usedFallback: false, latencyMs: latencyMs() };
  } catch (error) {
    if (!route.fallback || !isRetryable(error)) throw error;
    const value = await attempt(route.fallback, AbortSignal.timeout(timeoutMs));
    return { value, model: route.fallback, usedFallback: true, latencyMs: latencyMs() };
  }
}

function isRetryable(error: unknown): boolean {
  if (error instanceof Error && TIMEOUT_ERRORS.has(error.name)) return true;
  const status = statusOf(error);
  return status === REQUEST_TIMEOUT || status === RATE_LIMITED || status >= SERVER_ERROR;
}

/**
 * The provider's APICallError and the Vercel gateway's GatewayError (not an APICallError: a
 * gateway 503 used to fail the turn, lab batch 7) both carry the HTTP status as statusCode.
 */
const withStatus = z.object({ statusCode: z.number() });

function statusOf(error: unknown): number {
  return withStatus.safeParse(error).data?.statusCode ?? 0;
}
