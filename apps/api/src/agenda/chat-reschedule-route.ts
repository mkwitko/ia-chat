import { AgendaError, UndoResult, undoChatReschedule } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';
import { calendarOf } from './booking-routes.ts';
import { idParams } from './schemas.ts';

// H-227: "Desfazer" on a move the professional's chat made: the appointment goes back to the old
// time (same permission as booking from the agenda). Taken meanwhile: 409 slot_taken.

const ENTITY = 'chat_reschedule';
export const UNDO_PATH = '/api/agenda/chat-reschedules/:id/undo';

export function registerChatRescheduleRoute(app: FastifyInstance): void {
  app.post(UNDO_PATH, { preHandler: requireTenant(Permission.agendaBook) }, undo);
}

async function undo(request: FastifyRequest, reply: FastifyReply) {
  const params = idParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const result = await undoChatReschedule(request.server.db, {
    tenantId: tenant.tenantId,
    id: params.data.id,
    now: new Date(),
    calendar: await calendarOf(request, tenant),
  });
  if (result === UndoResult.notFound) return notFound(reply);
  if (result === UndoResult.conflict)
    return reply.code(HttpStatus.conflict).send({ error: AgendaError.slotTaken });
  const entry = { entity: ENTITY, entityId: params.data.id, action: AuditAction.update };
  await tenant.withTenant((tx) => audit(tx, tenant, entry));
  return reply.code(HttpStatus.ok).send({ result });
}
