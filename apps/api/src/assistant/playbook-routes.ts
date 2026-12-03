import { parsePlaybook, playbookStepsSchema } from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// H-77, spec 10 "Assistente": the owner's "Roteiro de atendimento". `steps: null` = never saved,
// so the panel offers the area's ready roteiro; the assistant reads only saved steps.

export const PLAYBOOK_PATH = '/api/assistant/playbook';
const ENTITY = 'assistant_playbook';

const bodySchema = z.object({ steps: playbookStepsSchema }).strict();

export function registerPlaybookRoutes(app: FastifyInstance): void {
  app.get(PLAYBOOK_PATH, { preHandler: requireTenant(Permission.assistantRead) }, readPlaybook);
  app.put(PLAYBOOK_PATH, { preHandler: requireTenant(Permission.assistantManage) }, savePlaybook);
}

function readPlaybook(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const row = await tx.assistantPlaybook.findUnique({ where: { tenantId: tenant.tenantId } });
    return { steps: row ? parsePlaybook(row.steps) : null };
  });
}

async function savePlaybook(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  return tenant.withTenant(async (tx) => {
    const where = { tenantId: tenant.tenantId };
    const before = await tx.assistantPlaybook.findUnique({ where, select: { steps: true } });
    await tx.assistantPlaybook.upsert({
      where,
      create: { ...where, steps: body.steps },
      update: { steps: body.steps },
    });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: before ? AuditAction.update : AuditAction.create,
      ...(before ? { before: { steps: parsePlaybook(before.steps) } } : {}),
      after: body,
    });
    return { steps: body.steps };
  });
}
