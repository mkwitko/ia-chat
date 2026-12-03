import { anamnesisUrl, answerLinesSchema, decryptToken, type AnswerLine } from '@app/core';
import { createAnamnesisForm } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';

// H-81 (spec 06 "Anamnese"): the answers on the client page. Health data (LGPD art. 11): only
// the owner and the professional (agenda manage, like the exam summary, H-53); every read is
// audited (who, which client, never the content); never a prompt, report, export or log.
// GET    /api/customers/:id/anamnesis -> { forms: [{ id, createdAt, expiresAt, sentAt, answeredAt, answers }] }
// POST   /api/customers/:id/anamnesis/link -> { url } (the only time the secret is shown)
// DELETE /api/customers/:id/anamnesis/:formId -> 204

export const ENTITY = 'anamnesis_form';
const PATH = '/api/customers/:id/anamnesis';
const NO_CONTENT = 204;

const params = z.object({ id: z.uuid() });
const itemParams = z.object({ id: z.uuid(), formId: z.uuid() });

export interface AnamnesisConfig {
  /** HEALTH_DATA_KEY: without it no answer can be stored, so no link is made either. */
  key: string | undefined;
  webOrigin: string;
}

export function registerAnamnesisCustomerRoutes(app: FastifyInstance, config: AnamnesisConfig) {
  const guard = { preHandler: requireTenant(Permission.agendaManage) };
  app.get(PATH, guard, (request, reply) => list(request, reply, config.key));
  app.post(`${PATH}/link`, guard, (request, reply) => makeLink(request, reply, config));
  app.delete(`${PATH}/:formId`, guard, erase);
}

function readSheet(stored: string | null, key: string | undefined): AnswerLine[] | null {
  if (!stored || !key) return null;
  try {
    const sheet = answerLinesSchema.safeParse(JSON.parse(decryptToken(stored, key)));
    return sheet.success ? sheet.data : null;
  } catch {
    return null;
  }
}

async function list(request: FastifyRequest, reply: FastifyReply, key: string | undefined) {
  const id = params.safeParse(request.params);
  if (!id.success) return notFound(reply);
  const tenant = tenantOf(request);
  const rows = await tenant.withTenant(async (tx) => {
    const found = await tx.anamnesisForm.findMany({
      where: { contactId: id.data.id },
      orderBy: { createdAt: 'desc' },
    });
    if (found.some((row) => row.answeredAt))
      await audit(tx, tenant, { entity: ENTITY, entityId: id.data.id, action: AuditAction.read });
    return found;
  });
  const forms = rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    sentAt: row.sentAt,
    answeredAt: row.answeredAt,
    answers: readSheet(row.answers, key),
  }));
  return { forms };
}

async function makeLink(request: FastifyRequest, reply: FastifyReply, config: AnamnesisConfig) {
  const id = params.safeParse(request.params);
  if (!id.success) return notFound(reply);
  if (!config.key)
    return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.anamnesisOff });
  const tenant = tenantOf(request);
  const contactId = id.data.id;
  const made = await tenant.withTenant(async (tx) => {
    if (!(await tx.contact.findUnique({ where: { id: contactId }, select: { id: true } })))
      return undefined;
    const form = await createAnamnesisForm(tx, {
      tenantId: tenant.tenantId,
      contactId,
      now: new Date(),
    });
    if (form)
      await audit(tx, tenant, { entity: ENTITY, entityId: form.id, action: AuditAction.create });
    return form;
  });
  if (made === undefined) return notFound(reply);
  if (!made) return reply.code(HttpStatus.conflict).send({ error: ErrorCode.anamnesisOff });
  return { url: anamnesisUrl(config.webOrigin, made.token) };
}

async function erase(request: FastifyRequest, reply: FastifyReply) {
  const ids = itemParams.safeParse(request.params);
  if (!ids.success) return notFound(reply);
  const tenant = tenantOf(request);
  const { id: contactId, formId } = ids.data;
  const deleted = await tenant.withTenant(async (tx) => {
    const { count } = await tx.anamnesisForm.deleteMany({ where: { id: formId, contactId } });
    if (count > 0)
      await audit(tx, tenant, { entity: ENTITY, entityId: formId, action: AuditAction.archive });
    return count > 0;
  });
  return deleted ? reply.code(NO_CONTENT).send() : notFound(reply);
}
