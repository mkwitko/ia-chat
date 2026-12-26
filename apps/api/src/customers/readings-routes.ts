import { ReadingKind, ReadingState, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { registerExamRoutes } from './exams-routes.ts';

// H-53: what was read from the client's document images, as suggestions for the client record.
// GET  /api/customers/:id/readings -> { documents: [{ id, createdAt, fields, current }] }
// POST /api/customers/:id/readings/:readingId { accept: ('fullName'|'cpf'|'birthDate')[] }
//      copies only the accepted fields to the record; an empty list dismisses the suggestion.
// The values never go to the audit trail (personal data), only which fields were accepted.

const READINGS_PATH = '/api/customers/:id/readings';
const ITEM_PATH = `${READINGS_PATH}/:readingId`;
const ENTITY = 'image_reading';

export const IdField = { fullName: 'fullName', cpf: 'cpf', birthDate: 'birthDate' } as const;
export type IdField = (typeof IdField)[keyof typeof IdField];

const params = z.object({ id: z.uuid() });
const itemParams = z.object({ id: z.uuid(), readingId: z.uuid() });
const bodySchema = z.object({ accept: z.array(z.enum(IdField)) }).strict();
const fieldsSchema = z.object({
  fullName: z.string().nullable(),
  cpf: z.string().nullable(),
  birthDate: z.string().nullable(),
});
type Fields = z.infer<typeof fieldsSchema>;

export function registerReadingRoutes(app: FastifyInstance): void {
  // CPF and birth date are read and saved by the owner or the professional only (conservative).
  app.get(READINGS_PATH, { preHandler: requireTenant(Permission.agendaManage) }, list);
  app.post(ITEM_PATH, { preHandler: requireTenant(Permission.agendaManage) }, decide);
  registerExamRoutes(app);
}

const ISO_DAY_LENGTH = 10;
const dateOnly = (date: Date | null) => date?.toISOString().slice(0, ISO_DAY_LENGTH) ?? null;

async function documents(tx: Tx, contactId: string) {
  const contact = await tx.contact.findUnique({ where: { id: contactId } });
  if (!contact) return null;
  const rows = await tx.imageReading.findMany({
    where: { contactId, kind: ReadingKind.id_document, state: ReadingState.suggested },
    orderBy: { createdAt: 'desc' },
  });
  const current = {
    fullName: contact.name,
    cpf: contact.document,
    birthDate: dateOnly(contact.birthDate),
  };
  return rows.flatMap((row) => {
    const fields = fieldsSchema.safeParse(row.data);
    return fields.success
      ? [{ id: row.id, createdAt: row.createdAt, fields: fields.data, current }]
      : [];
  });
}

async function list(request: FastifyRequest, reply: FastifyReply) {
  const id = params.safeParse(request.params);
  if (!id.success) return notFound(reply);
  const found = await tenantOf(request).withTenant((tx) => documents(tx, id.data.id));
  return found ? { documents: found } : notFound(reply);
}

/** The contact columns for the accepted fields. */
function changesOf(fields: Fields, accept: readonly IdField[]) {
  return {
    ...(accept.includes(IdField.fullName) && fields.fullName ? { name: fields.fullName } : {}),
    ...(accept.includes(IdField.cpf) && fields.cpf ? { document: fields.cpf } : {}),
    ...(accept.includes(IdField.birthDate) && fields.birthDate
      ? { birthDate: new Date(`${fields.birthDate}T00:00:00Z`) }
      : {}),
  };
}

async function decide(request: FastifyRequest, reply: FastifyReply) {
  const ids = itemParams.safeParse(request.params);
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  if (!ids.success) return notFound(reply);
  const { tenant, body } = input;
  const { id: contactId, readingId } = ids.data;
  return tenant.withTenant(async (tx) => {
    const reading = await tx.imageReading.findFirst({
      where: {
        id: readingId,
        contactId,
        kind: ReadingKind.id_document,
        state: ReadingState.suggested,
      },
    });
    const fields = fieldsSchema.safeParse(reading?.data);
    if (!reading || !fields.success) return notFound(reply);
    const accepted = body.accept.length > 0;
    await tx.contact.update({
      where: { id: contactId },
      data: changesOf(fields.data, body.accept),
    });
    await tx.imageReading.update({
      where: { id: readingId },
      data: { state: accepted ? ReadingState.accepted : ReadingState.dismissed },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: readingId,
      action: AuditAction.update,
      after: { accept: body.accept },
    });
    return { documents: await documents(tx, contactId) };
  });
}
