import type { Feature } from '@app/core';
import { featureEnabledIn } from '@app/db';
import type { preHandlerAsyncHookHandler } from 'fastify';
import { ErrorCode, HttpStatus } from '../http.ts';
import { tenantOf } from '../setup/guarded.ts';

/** preHandler after requireTenant: answers 403 `feature_off` when the feature does not run. */
export function requireFeature(feature: Feature): preHandlerAsyncHookHandler {
  return async function featureGuard(request, reply) {
    const tenant = tenantOf(request);
    const on = await tenant.withTenant((tx) => featureEnabledIn(tx, tenant.tenantId, feature));
    if (!on) return reply.status(HttpStatus.forbidden).send({ error: ErrorCode.featureOff });
  };
}
