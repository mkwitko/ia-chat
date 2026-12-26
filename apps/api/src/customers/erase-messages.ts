import { readMediaInfo, type MediaStore } from '@app/core';
import { Prisma, type Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';

// RF-61 (spec 06): a data-subject request to erase what the contact wrote. Text, media (the R2
// objects too), image readings, anamnesis answers and conversation summaries go; author, type, time and status stay,
// like the retention job (H-34). The audit entry names only the contact.
// Owner and professional only: it cannot be undone.
// DELETE /api/customers/:id/messages -> 204

const PATH = '/api/customers/:id/messages';
const ENTITY = 'contact_messages';
const NO_CONTENT = 204;
const params = z.object({ id: z.uuid() });

export type EraseStore = Pick<MediaStore, 'delete'> | undefined;

export function registerEraseMessagesRoute(app: FastifyInstance, store: EraseStore): void {
  const guard = { preHandler: requireTenant(Permission.agendaManage) };
  app.delete(PATH, guard, (request, reply) => erase(request, reply, store));
}

async function erase(request: FastifyRequest, reply: FastifyReply, store: EraseStore) {
  const ids = params.safeParse(request.params);
  if (!ids.success) return notFound(reply);
  const tenant = tenantOf(request);
  const contactId = ids.data.id;
  const outcome = await eraseContent(tenant, contactId, store);
  if (outcome === EraseOutcome.missing) return notFound(reply);
  if (outcome === EraseOutcome.noStore)
    return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.notFound });
  await tenant.withTenant((tx) =>
    audit(tx, tenant, { entity: ENTITY, entityId: contactId, action: AuditAction.archive }),
  );
  return reply.code(NO_CONTENT).send();
}

export const EraseOutcome = { done: 'done', missing: 'missing', noStore: 'no_store' } as const;
export type EraseOutcome = (typeof EraseOutcome)[keyof typeof EraseOutcome];

/** What the person wrote and what was read from it; the caller audits. */
export async function eraseContent(
  tenant: TenantContext,
  contactId: string,
  store: EraseStore,
): Promise<EraseOutcome> {
  const rows = await tenant.withTenant(async (tx) => {
    const contact = await tx.contact.findUnique({ where: { id: contactId } });
    if (!contact || contact.erasedAt) return null;
    return tx.message.findMany({
      where: { conversation: { contactId }, redactedAt: null },
      select: { id: true, media: true },
    });
  });
  if (!rows) return EraseOutcome.missing;
  const keys = rows.flatMap((row) => readMediaInfo(row.media)?.key ?? []);
  if (keys.length > 0 && !store) return EraseOutcome.noStore;
  // Objects first: if R2 refuses, the rows still point at them and the request can be repeated.
  for (const key of keys) await store?.delete(key);
  const messageIds = rows.map((row) => row.id);
  await tenant.withTenant((tx) => redact(tx, contactId, messageIds));
  return EraseOutcome.done;
}

async function redact(tx: Tx, contactId: string, messageIds: string[]): Promise<void> {
  await tx.message.updateMany({
    where: { id: { in: messageIds } },
    data: { text: null, media: Prisma.DbNull, redactedAt: new Date() },
  });
  // The draft and the proposal repeat what the client said.
  await tx.turn.updateMany({
    where: { conversation: { contactId } },
    data: { draftText: null, proposal: Prisma.DbNull },
  });
  await tx.imageReading.deleteMany({ where: { contactId } });
  // H-81: the anamnesis answers are health data the client gave; they go with the request.
  await tx.anamnesisForm.deleteMany({ where: { contactId } });
  // JOR-03 (H-127): what the client said about his preferences goes too.
  await tx.contactFact.deleteMany({ where: { contactId } });
  // JOR-07 (H-134): and how the client rated the visits.
  await tx.satisfactionResponse.deleteMany({ where: { contactId } });
  await tx.conversation.updateMany({
    where: { contactId },
    data: { summary: null, summaryUntil: null },
  });
}
