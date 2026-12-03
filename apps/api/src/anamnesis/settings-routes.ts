import { anamnesisQuestionsSchema, parseQuestions } from '@app/core';
import { AnamnesisTrigger } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// H-81, spec 10 "Assistente › Anamnese": the questionnaire, off by default. The questions are
// the professional's text (no health data), so the receptionist may read them, like the roteiro.

const PATH = '/api/assistant/anamnesis';
const ENTITY = 'anamnesis_settings';

const bodySchema = z
  .object({
    enabled: z.boolean(),
    trigger: z.enum(AnamnesisTrigger),
    questions: anamnesisQuestionsSchema,
  })
  .strict();

export function registerAnamnesisSettingsRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
}

/** `questions: null` = never saved: the panel offers the area's ready questionnaire. */
function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const row = await tx.anamnesisSettings.findUnique({ where: { tenantId: tenant.tenantId } });
    if (!row)
      return { enabled: false, trigger: AnamnesisTrigger.after_first_booking, questions: null };
    return { enabled: row.enabled, trigger: row.trigger, questions: parseQuestions(row.questions) };
  });
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    const where = { tenantId: tenant.tenantId };
    const before = await tx.anamnesisSettings.findUnique({ where });
    await tx.anamnesisSettings.upsert({ where, create: { ...where, ...body }, update: body });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: before ? AuditAction.update : AuditAction.create,
      ...(before
        ? {
            before: {
              enabled: before.enabled,
              trigger: before.trigger,
              questions: parseQuestions(before.questions),
            },
          }
        : {}),
      after: body,
    });
    return body;
  });
}
