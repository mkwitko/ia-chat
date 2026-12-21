import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import { activeGrant } from '../operator/grants.ts';
import { operatorRole, type PermissionRequest } from './access.ts';

// H-209 (owner, 21/12/2026): the operator opens a client's panel to help with the setup. The
// panel sends the client's id in this header; the session stays the operator's own.
export const ACT_AS_HEADER = 'x-act-as-tenant';

export type ActAsResult =
  { ok: true; userId: string } | { ok: false; status: number; error: ErrorCode };

const deny = (error: ErrorCode): ActAsResult => ({
  ok: false,
  status: HttpStatus.forbidden,
  error,
});
const tenantIdSchema = z.uuid();

/** The client's id the panel asked to act as, or null for a normal request. */
export function actAsTenantOf(request: FastifyRequest): string | null {
  const value = request.headers[ACT_AS_HEADER];
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/**
 * The operator, an active grant on that tenant and a permission the operator role holds. A route
 * guarded without a permission (conversations, home, customers) never opens to the operator.
 */
export async function resolveActAs(
  request: FastifyRequest,
  tenantId: string,
  permission?: PermissionRequest,
): Promise<ActAsResult> {
  const { auth, db, operatorEmails } = request.server;
  const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
  if (!session) return { ok: false, status: HttpStatus.unauthorized, error: ErrorCode.noSession };
  const { id: userId, email, emailVerified } = session.user;
  if (!emailVerified || !operatorEmails.includes(email.toLowerCase())) {
    return deny(ErrorCode.forbidden);
  }
  if (!tenantIdSchema.safeParse(tenantId).success) return deny(ErrorCode.forbidden);
  if (!permission || !operatorRole.authorize(permission).success) return deny(ErrorCode.forbidden);
  const grant = await db.withTenant(tenantId, (tx) => activeGrant(tx, userId, new Date()));
  if (!grant) return deny(ErrorCode.noGrant);
  return { ok: true, userId };
}
