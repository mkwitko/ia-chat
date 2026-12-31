import { DEFAULT_REMINDER_OFFSETS_MINUTES, NOTICE_GROUPS } from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// H-303 adds the notices to the professional: `notices` is the whole list of what stays on.
// H-290: on and off for the two messages that are not a feature of the plan. The worker reads the
// switch when a message is due, so nothing scheduled is lost by turning it off and on again.

const PATH = '/api/notifications/message-switches';
const ENTITY = 'message_switches';
const SELECT = {
  confirmationEnabled: true,
  remindersEnabled: true,
  reminderOffsetsMinutes: true,
  mutedNotices: true,
} as const;

const bodySchema = z
  .object({
    confirmation: z.boolean(),
    reminders: z.boolean(),
    notices: z.array(z.enum(NOTICE_GROUPS)),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0);

const rowOf = (tx: Tx, id: string) =>
  tx.tenant.findUniqueOrThrow({ where: { id }, select: SELECT });
const viewOf = (row: Awaited<ReturnType<typeof rowOf>>) => ({
  confirmation: row.confirmationEnabled,
  /** On with no time chosen sends nothing: it counts as off. */
  reminders: row.remindersEnabled && row.reminderOffsetsMinutes.length > 0,
  notices: NOTICE_GROUPS.filter((group) => !row.mutedNotices.includes(group)),
});

export function registerSwitchRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
}

function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => viewOf(await rowOf(tx, tenant.tenantId)));
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const { tenantId } = tenant;
  return tenant.withTenant(async (tx) => {
    const before = await rowOf(tx, tenantId);
    const noTimes = body.reminders === true && before.reminderOffsetsMinutes.length === 0;
    const { notices } = body;
    const after = await tx.tenant.update({
      where: { id: tenantId },
      data: {
        confirmationEnabled: body.confirmation ?? before.confirmationEnabled,
        remindersEnabled: body.reminders ?? before.remindersEnabled,
        ...(notices && {
          mutedNotices: NOTICE_GROUPS.filter((group) => !notices.includes(group)),
        }),
        ...(noTimes && { reminderOffsetsMinutes: [...DEFAULT_REMINDER_OFFSETS_MINUTES] }),
      },
      select: SELECT,
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenantId,
      action: AuditAction.update,
      before: viewOf(before),
      after: viewOf(after),
    });
    return viewOf(after);
  });
}
