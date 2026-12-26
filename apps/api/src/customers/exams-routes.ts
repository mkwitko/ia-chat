import { ReadingKind } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';

// H-53 (owner decision, 26/11/2026; spec 06): the factual summary of a medical request or exam
// image, health data (LGPD art. 11). Only the owner and the professional see it, on the client
// page; it never goes to a prompt, a report, a log or the audit trail, and it is erased with the
// message media (90 days) or right away here.
// GET    /api/customers/:id/exams -> { exams: [{ id, createdAt, summary }] }
// DELETE /api/customers/:id/exams/:readingId -> 204

const EXAMS_PATH = '/api/customers/:id/exams';
const ITEM_PATH = `${EXAMS_PATH}/:readingId`;
const ENTITY = 'image_reading';
const NO_CONTENT = 204;

const params = z.object({ id: z.uuid() });
const itemParams = z.object({ id: z.uuid(), readingId: z.uuid() });
const dataSchema = z.object({ summary: z.string() });

export function registerExamRoutes(app: FastifyInstance): void {
  const guard = { preHandler: requireTenant(Permission.agendaManage) };
  app.get(EXAMS_PATH, guard, list);
  app.delete(ITEM_PATH, guard, erase);
}

async function list(request: FastifyRequest, reply: FastifyReply) {
  const id = params.safeParse(request.params);
  if (!id.success) return notFound(reply);
  const tenant = tenantOf(request);
  const contactId = id.data.id;
  const rows = await tenant.withTenant(async (tx) => {
    const found = await tx.imageReading.findMany({
      where: { contactId, kind: ReadingKind.medical_request },
      orderBy: { createdAt: 'desc' },
    });
    // Health data: who opened it and when, as the anamnesis does (H-81); never the content.
    if (found.length > 0)
      await audit(tx, tenant, { entity: ENTITY, entityId: contactId, action: AuditAction.read });
    return found;
  });
  const exams = rows.flatMap((row) => {
    const data = dataSchema.safeParse(row.data);
    return data.success
      ? [{ id: row.id, createdAt: row.createdAt, summary: data.data.summary }]
      : [];
  });
  return { exams };
}

async function erase(request: FastifyRequest, reply: FastifyReply) {
  const ids = itemParams.safeParse(request.params);
  if (!ids.success) return notFound(reply);
  const tenant = tenantOf(request);
  const { id: contactId, readingId } = ids.data;
  const deleted = await tenant.withTenant(async (tx) => {
    const { count } = await tx.imageReading.deleteMany({
      where: { id: readingId, contactId, kind: ReadingKind.medical_request },
    });
    if (count > 0)
      await audit(tx, tenant, { entity: ENTITY, entityId: readingId, action: AuditAction.archive });
    return count > 0;
  });
  return deleted ? reply.code(NO_CONTENT).send() : notFound(reply);
}
