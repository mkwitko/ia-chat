import { ActorType, type TenantTxOptions, type Tx } from '@app/db';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { ErrorCode, HttpStatus } from '../http.ts';
import { isRole, operatorRole, roles, type PermissionRequest, type Role } from './access.ts';
import { actAsTenantOf, resolveActAs } from './operator-tenant.ts';

/** H-209: the platform operator inside a client's panel. */
export const OPERATOR_ROLE = 'operator';
export type TenantRole = Role | typeof OPERATOR_ROLE;

export interface TenantContext {
  tenantId: string;
  userId: string;
  role: TenantRole;
  /** Who acts, for the audit log: the member (user) or the operator (H-209). */
  actorType: ActorType;
  /** Runs fn inside withTenant for this request's tenant (RN-01). */
  withTenant<T>(fn: (tx: Tx) => Promise<T>, options?: TenantTxOptions): Promise<T>;
}

declare module 'fastify' {
  interface FastifyRequest {
    tenant?: TenantContext;
  }
}

/** Whether this request's member (or the operator) holds the permission. */
export function can(tenant: TenantContext, permission: PermissionRequest): boolean {
  const role = tenant.role === OPERATOR_ROLE ? operatorRole : roles[tenant.role];
  return role.authorize(permission).success;
}

/**
 * preHandler: resolves user, active tenant and role, checks membership in the database
 * (not only the session) and the permission, then exposes request.tenant.
 */
export function requireTenant(permission?: PermissionRequest): preHandlerAsyncHookHandler {
  return async function tenantGuard(request, reply) {
    const actAs = actAsTenantOf(request);
    if (actAs) return operatorGuard(request, reply, { tenantId: actAs, permission });
    const { auth, db } = request.server;
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) return deny(reply, HttpStatus.unauthorized, ErrorCode.noSession);

    const tenantId = session.session.activeOrganizationId;
    if (!tenantId) return deny(reply, HttpStatus.forbidden, ErrorCode.noActiveTenant);

    const userId = session.user.id;
    const membership = await db.client.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
    });
    if (!membership || !isRole(membership.role)) {
      return deny(reply, HttpStatus.forbidden, ErrorCode.notAMember);
    }
    const role = membership.role;
    if (permission && !roles[role].authorize(permission).success) {
      return deny(reply, HttpStatus.forbidden, ErrorCode.forbidden);
    }
    request.tenant = contextOf(request, { tenantId, userId, role, actorType: ActorType.user });
  };
}

interface ActAsRequest {
  tenantId: string;
  permission: PermissionRequest | undefined;
}

async function operatorGuard(request: FastifyRequest, reply: FastifyReply, ask: ActAsRequest) {
  const result = await resolveActAs(request, ask.tenantId, ask.permission);
  if (!result.ok) return deny(reply, result.status, result.error);
  request.tenant = contextOf(request, {
    tenantId: ask.tenantId,
    userId: result.userId,
    role: OPERATOR_ROLE,
    actorType: ActorType.operator,
  });
}

function contextOf(
  request: FastifyRequest,
  base: Omit<TenantContext, 'withTenant'>,
): TenantContext {
  const { db } = request.server;
  return { ...base, withTenant: (fn, options) => db.withTenant(base.tenantId, fn, options) };
}

function deny(reply: FastifyReply, status: number, error: ErrorCode): FastifyReply {
  return reply.status(status).send({ error });
}
