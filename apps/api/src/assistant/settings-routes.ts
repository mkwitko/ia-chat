import { Autonomy, IdentityMode } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { registerPlaybookRoutes } from './playbook-routes.ts';
import { registerPreregistrationRoutes } from './preregistration-routes.ts';

export const SETTINGS_PATH = '/api/assistant/settings';

const AUDIT_ENTITY = 'assistant_settings';
const AUDIT_ACTION = 'update';
const MAX_NAME = 40;
const FIELDS = {
  autonomy: true,
  identityMode: true,
  assistantName: true,
  resumeAfterMinutes: true,
} as const;
/** H-211: 15 min to 7 days; null = only the panel button gives the conversation back. */
const MIN_RESUME = 15;
const MAX_RESUME = 10_080;

const bodySchema = z
  .object({
    autonomy: z.enum(Autonomy),
    identityMode: z.enum(IdentityMode),
    assistantName: z.string().trim().min(1).max(MAX_NAME),
    resumeAfterMinutes: z.int().min(MIN_RESUME).max(MAX_RESUME).nullable().optional(),
  })
  .strict();

/** Spec 10, "Assistente": autonomy (RF-13), identity (spec 01), the name and the roteiro (H-77). */
export function registerAssistantSettingsRoutes(app: FastifyInstance): void {
  registerPlaybookRoutes(app);
  registerPreregistrationRoutes(app);
  app.get(SETTINGS_PATH, { preHandler: requireTenant(Permission.assistantRead) }, readSettings);
  app.put(SETTINGS_PATH, { preHandler: requireTenant(Permission.assistantManage) }, saveSettings);
}

async function readSettings(request: FastifyRequest, reply: FastifyReply) {
  const tenant = request.tenant;
  if (!tenant) return reply.code(HttpStatus.forbidden).send({ error: ErrorCode.forbidden });
  return tenant.withTenant(async (tx) => {
    const { name, ...settings } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: { ...FIELDS, name: true },
    });
    // Same fallback as the agent: the first professional, else the tenant (preview only).
    const professional = await tx.professional.findFirst({ orderBy: { createdAt: 'asc' } });
    return { ...settings, professionalName: professional?.name ?? name };
  });
}

async function saveSettings(request: FastifyRequest, reply: FastifyReply) {
  const body = bodySchema.safeParse(request.body);
  const tenant = request.tenant;
  if (!body.success || !tenant)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  return tenant.withTenant(async (tx) => {
    const where = { id: tenant.tenantId };
    const before = await tx.tenant.findUniqueOrThrow({ where, select: FIELDS });
    // The panel before H-211 did not send the resume time: keep the stored one.
    const { resumeAfterMinutes, ...rest } = body.data;
    const data = resumeAfterMinutes === undefined ? rest : { ...rest, resumeAfterMinutes };
    const after = await tx.tenant.update({ where, data, select: FIELDS });
    await tx.auditLog.create({
      data: {
        tenantId: tenant.tenantId,
        actorType: tenant.actorType,
        actorId: tenant.userId,
        action: AUDIT_ACTION,
        entity: AUDIT_ENTITY,
        entityId: tenant.tenantId,
        before,
        after,
      },
    });
    return after;
  });
}
