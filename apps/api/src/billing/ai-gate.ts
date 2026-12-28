import { SetupFee, TenantStatus } from '@app/db';
import type { preHandlerAsyncHookHandler } from 'fastify';
import { requireTenant } from '../auth/tenant-guard.ts';
import type { PermissionRequest } from '../auth/access.ts';
import { ErrorCode, HttpStatus } from '../http.ts';

/**
 * H-114 (owner, 07/12/2026): no AI before the setup fee. Open once the fee's first installment is
 * paid (`paid`), the fee is waived, or the tenant is active (paying, or a courtesy account the
 * operator opened). H-266: and during the 7 free days, whose conversations are capped.
 */
export const aiAllowed = (row: { setupFee: SetupFee; status: TenantStatus }): boolean =>
  row.setupFee !== SetupFee.due ||
  row.status === TenantStatus.active ||
  row.status === TenantStatus.trial;

const aiAccess: preHandlerAsyncHookHandler = async (request, reply) => {
  const tenant = request.tenant;
  if (!tenant) return;
  const row = await tenant.withTenant((tx) =>
    tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { setupFee: true, status: true },
    }),
  );
  if (!aiAllowed(row))
    return reply.code(HttpStatus.paymentRequired).send({ error: ErrorCode.setupFeeUnpaid });
};

/** preHandler chain for every route that calls a model: tenant guard, then the payment gate. */
export const requireAi = (permission: PermissionRequest) => [requireTenant(permission), aiAccess];
