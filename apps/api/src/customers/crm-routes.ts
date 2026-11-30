import {
  CRM_MAX_TAGS,
  CRM_NOTES_MAX_LENGTH,
  CRM_TAG_MAX_LENGTH,
  Feature,
  normalizeTags,
} from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireFeature } from '../features/feature-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';

// H-58 (spec 10, "Clientes"): the owner's tags and private note, behind Feature.crm. The note is
// never sent to the model, a report or a log, and the audit trail records only that it changed.
// GET /api/customers/tags -> string[] ; PATCH /api/customers/:id/crm { tags?, notes? }

const TAGS_PATH = '/api/customers/tags';
const ITEM_PATH = '/api/customers/:id/crm';
const ENTITY = 'contact';

const idParams = z.object({ id: z.uuid() });
const crmSchema = z
  .object({
    tags: z
      .array(z.string().trim().min(1).max(CRM_TAG_MAX_LENGTH))
      .max(CRM_MAX_TAGS)
      .transform(normalizeTags)
      .optional(),
    /** Empty text clears the note. */
    notes: z
      .string()
      .trim()
      .max(CRM_NOTES_MAX_LENGTH)
      .transform((text) => (text.length > 0 ? text : null))
      .nullable()
      .optional(),
  })
  .strict();

export function registerCrmRoutes(app: FastifyInstance): void {
  const read = { preHandler: [requireTenant(), requireFeature(Feature.crm)] };
  const change = {
    preHandler: [requireTenant(Permission.agendaBook), requireFeature(Feature.crm)],
  };
  app.get(TAGS_PATH, read, listTags);
  app.patch(ITEM_PATH, change, save);
}

/** Every tag in use, one spelling each, for the filter. */
async function listTags(request: FastifyRequest) {
  const rows = await tenantOf(request).withTenant((tx) =>
    tx.contact.findMany({ where: { tags: { isEmpty: false } }, select: { tags: true } }),
  );
  return normalizeTags(rows.flatMap((row) => row.tags)).toSorted((a, b) => a.localeCompare(b));
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, crmSchema);
  const params = idParams.safeParse(request.params);
  if (!input) return reply;
  if (!params.success) return notFound(reply);
  const { tenant, body } = input;
  const data = {
    ...(body.tags === undefined ? {} : { tags: body.tags }),
    ...(body.notes === undefined ? {} : { notes: body.notes }),
  };
  const done = await tenant.withTenant(async (tx) => {
    const updated = await tx.contact.updateMany({ where: { id: params.data.id }, data });
    if (updated.count === 0) return false;
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: params.data.id,
      action: AuditAction.update,
      after: { tags: body.tags, notesChanged: body.notes !== undefined },
    });
    return true;
  });
  return done ? { updated: true } : notFound(reply);
}
