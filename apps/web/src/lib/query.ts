import { MutationCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

const MAX_RETRIES = 2;
const CLIENT_ERROR = 400;
const SERVER_ERROR = 500;
const TOO_MANY_REQUESTS = 429;
const RATE_LIMIT_RETRIES = 3;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 8000;
const GROWTH = 2;
/** How long a failed change can still be offered again from its error message. */
// ponytail: matched by time, not by error; pass the retry from the call site if this ever
// attaches to an unrelated message.
const RETRY_FRESH_MS = 500;

/**
 * A 4xx answer will not change by asking again, except 429 (too many requests), which waits and
 * asks again; network and 5xx errors get two retries.
 */
export function shouldRetry(failures: number, error: Error): boolean {
  if (error instanceof ApiError && error.status === TOO_MANY_REQUESTS)
    return failures < RATE_LIMIT_RETRIES;
  const clientError =
    error instanceof ApiError && error.status >= CLIENT_ERROR && error.status < SERVER_ERROR;
  return !clientError && failures < MAX_RETRIES;
}

/** Doubling pauses (0.5 s, 1 s, 2 s…), capped: a burst of navigation backs off instead of failing. */
export const retryDelay = (failures: number) =>
  Math.min(BASE_DELAY_MS * GROWTH ** failures, MAX_DELAY_MS);

let lastFailed: { at: number; run: () => Promise<unknown> } | null = null;

/**
 * The change that just failed, to put a "Tentar de novo" button on its error message
 * (Nielsen 9). Null when nothing failed a moment ago. Taking it clears it.
 */
export function takeFailedChange(): (() => Promise<unknown>) | null {
  const failed = lastFailed;
  lastFailed = null;
  return failed && Date.now() - failed.at < RETRY_FRESH_MS ? failed.run : null;
}

const mutationCache = new MutationCache({
  onError: (...[, variables, , mutation]) => {
    lastFailed = { at: Date.now(), run: () => mutation.execute(variables) };
  },
});

export const queryClient = new QueryClient({
  mutationCache,
  defaultOptions: { queries: { retry: shouldRetry, retryDelay } },
});
