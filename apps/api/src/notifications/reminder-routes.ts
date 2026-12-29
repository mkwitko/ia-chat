import { MessageTemplates, reminderOffsetsSchema, renderTemplate } from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { registerAutoMessageRoutes } from './auto-message-routes.ts';
import { registerSwitchRoutes } from './switch-routes.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// RF-47: the reminders before each appointment. New bookings use them; already scheduled
// reminders keep their time. The preview is the template text with example values.

const PATH = '/api/notifications/reminders';
const ENTITY = 'reminders';
const SELECT = { reminderOffsetsMinutes: true } as const;
/** Fictitious values, only to show the patient's text. */
const EXAMPLE_PARAMS = ['Consulta', '15/03', '14:30', 'Rua das Flores, 100'] as const;
const PREVIEW = {
  confirmation: renderTemplate(MessageTemplates.confirmation, EXAMPLE_PARAMS),
  first: renderTemplate(MessageTemplates.reminder, EXAMPLE_PARAMS),
  near: renderTemplate(MessageTemplates.reminderNear, EXAMPLE_PARAMS),
} as const;

const bodySchema = z.object({ offsetsMinutes: reminderOffsetsSchema }).strict();

async function viewIn(tx: Tx, tenantId: string) {
  const row = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: SELECT });
  return { offsetsMinutes: row.reminderOffsetsMinutes, preview: PREVIEW };
}

export function registerReminderRoutes(app: FastifyInstance): void {
  registerAutoMessageRoutes(app);
  registerSwitchRoutes(app);
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
}

function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant((tx) => viewIn(tx, tenant.tenantId));
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    const before = await tx.tenant.findUniqueOrThrow({
      where: { id: tenant.tenantId },
      select: SELECT,
    });
    await tx.tenant.update({
      where: { id: tenant.tenantId },
      data: {
        reminderOffsetsMinutes: body.offsetsMinutes,
        // H-290: choosing a time is asking for the reminder.
        ...(body.offsetsMinutes.length > 0 && { remindersEnabled: true }),
      },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before,
      after: body,
    });
    return viewIn(tx, tenant.tenantId);
  });
}
