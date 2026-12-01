import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

const TOO_MANY_REQUESTS = 429;

/**
 * Rapid navigation can hit the auth rate limit (get-full-organization): wait and ask again,
 * with growing pauses, instead of leaving the shell without the clinic's name.
 */
const AUTH_RETRY = {
  type: 'exponential',
  attempts: 3,
  baseDelay: 500,
  maxDelay: 4000,
  shouldRetry: (response: Response | null) => response?.status === TOO_MANY_REQUESTS,
} as const;

/** Better Auth on the API (/api/auth), same origin through the Vite proxy in dev. */
export const authClient = createAuthClient({
  basePath: '/api/auth',
  plugins: [organizationClient()],
  fetchOptions: { retry: AUTH_RETRY },
});
