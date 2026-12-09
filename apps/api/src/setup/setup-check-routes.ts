import { activationBlocker, checkSetup } from '@app/core';
import type { FastifyInstance } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { tenantOf } from './guarded.ts';
import { setupSnapshot } from './setup-snapshot.ts';

// H-128 (JOR-04): what is missing or contradicts itself, for Início, the activation card and the
// simulator. Read only: it never changes the tenant, so a consultório already on stays on.

export const SETUP_CHECK_PATH = '/api/setup/check';

export function registerSetupCheckRoutes(app: FastifyInstance): void {
  app.get(SETUP_CHECK_PATH, { preHandler: requireTenant(Permission.assistantRead) }, (request) => {
    const tenant = tenantOf(request);
    return tenant.withTenant(async (tx) => {
      const issues = checkSetup(await setupSnapshot(tx, tenant.tenantId));
      return { blocked: activationBlocker(issues) !== null, issues };
    });
  });
}
