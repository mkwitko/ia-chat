import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest } from 'fastify';
import * as z from 'zod';
import { ErrorCode, HttpStatus } from '../http.ts';
import { operatorRole, type PermissionRequest } from './access.ts';

// H-209 (owner, 21/12/2026): the operator opens a client's panel as a debugging view. The panel
// sends the client's id in this header (or `?actAs=` for the event stream, since EventSource cannot
// send headers); the session stays the operator's own.
export const ACT_AS_HEADER = 'x-act-as-tenant';
export const ACT_AS_QUERY = 'actAs';
/** The query form is only for the event stream: a link must never act on a client. */
const GET = 'GET';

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
  const fromHeader = Array.isArray(value) ? value[0] : value;
  if (fromHeader !== undefined || request.method !== GET) return fromHeader ?? null;
  const query = z.object({ [ACT_AS_QUERY]: z.string() }).safeParse(request.query);
  return query.success ? query.data[ACT_AS_QUERY] : null;
}

/**
 * The verified operator account acting with the owner's permissions on that tenant. Each
 * request is not audited here: the panel opening is (`operator.tenant_read`, operator-routes).
 */
export async function resolveActAs(
  request: FastifyRequest,
  tenantId: string,
  permission?: PermissionRequest,
): Promise<ActAsResult> {
  const { auth, operatorEmails } = request.server;
  const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
  if (!session) return { ok: false, status: HttpStatus.unauthorized, error: ErrorCode.noSession };
  const { id: userId, email, emailVerified } = session.user;
  if (!emailVerified || !operatorEmails.includes(email.toLowerCase())) {
    return deny(ErrorCode.forbidden);
  }
  if (!tenantIdSchema.safeParse(tenantId).success) return deny(ErrorCode.forbidden);
  if (permission && !operatorRole.authorize(permission).success) return deny(ErrorCode.forbidden);
  return { ok: true, userId };
}
