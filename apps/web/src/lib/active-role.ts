import { readActAs } from './act-as';
import { authClient } from './auth-client';

const OWNER = 'owner';

/**
 * The caller's role in the active consultório. The operator inside a client's panel (H-209) is not
 * a member there and sees the owner's view.
 */
export function useActiveRole(): string | undefined {
  const member = authClient.useActiveMember().data?.role;
  return readActAs() ? OWNER : member;
}
