import type { AuditCalendarNow } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { tenantOf } from '../setup/guarded.ts';

// H-237: "Atualizar" on the agenda compares it with Google now (H-176, H-225): what the
// professional moved there moves here, without waiting for the hourly audit.

export const GOOGLE_SYNC_PATH = '/api/agenda/google-sync';
export const SyncStatus = {
  done: 'done',
  /** Still running when the wait ended; it finishes by itself. */
  pending: 'pending',
  /** No Google calendar connected: there is nothing to compare. */
  off: 'off',
} as const;

export function registerGoogleSyncRoute(app: FastifyInstance, auditNow?: AuditCalendarNow): void {
  app.post(
    GOOGLE_SYNC_PATH,
    { preHandler: requireTenant(Permission.agendaBook) },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { tenantId } = tenantOf(request);
      if (!auditNow || !(await app.calendar.resolve(tenantId))) return { status: SyncStatus.off };
      const result = await auditNow(tenantId);
      if (!result) return { status: SyncStatus.pending };
      if (result.skipped > 0)
        return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.calendarUnreadable });
      return { status: SyncStatus.done, updated: result.repaired, open: result.divergences };
    },
  );
}
