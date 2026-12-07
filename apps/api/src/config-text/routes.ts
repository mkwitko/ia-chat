import { Task, type AiGateway } from '@app/ai';
import {
  acceptChanges,
  applyBodySchema,
  describeChange,
  MAX_SENTENCE,
  modelProposalSchema,
  requestFor,
  type Change,
} from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireAi } from '../billing/ai-gate.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { callerFor, loadConfigState, succeeded, type ApiCaller } from './caller.ts';
import { CONFIG_INSTRUCTIONS, configInput } from './instructions.ts';
import { NOT_UNDERSTOOD } from './not-understood.ts';

// Research 09 #21 (H-109, owner, 07/12/2026), "Configurar falando": POST /propose turns one
// sentence into a before/after list and writes nothing; POST /apply runs each change through the
// route its normal form uses. Owner only (permission `features`, like the plan and Recursos).

export const PROPOSE_PATH = '/api/config-by-text/propose';
export const APPLY_PATH = '/api/config-by-text/apply';
const ENTITY = 'config_by_text';
const UNKNOWN = 'unknown';
const TARGET_MISSING = 'target_missing';

const proposeSchema = z.object({ text: z.string().trim().min(1).max(MAX_SENTENCE) }).strict();

export function registerConfigTextRoutes(
  app: FastifyInstance,
  deps: { gateway: AiGateway | undefined },
): void {
  const owner = { preHandler: requireTenant(Permission.featuresManage) };
  const ai = { preHandler: requireAi(Permission.featuresManage) };
  app.post(PROPOSE_PATH, ai, (request, reply) => propose({ app, ...deps }, request, reply));
  app.post(APPLY_PATH, owner, (request, reply) => apply(app, request, reply));
}

async function propose(
  { app, gateway }: { app: FastifyInstance; gateway: AiGateway | undefined },
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const input = parsed(request, reply, proposeSchema);
  if (!input) return reply;
  if (!gateway) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.suggestOff });
  const { tenant, body } = input;
  const state = await loadConfigState(callerFor(app, request), new Date());
  try {
    const raw = await gateway.extract({
      tenantId: tenant.tenantId,
      task: Task.configText,
      instructions: CONFIG_INSTRUCTIONS,
      input: configInput(body.text, state),
      schema: modelProposalSchema,
    });
    const changes = acceptChanges(raw, { text: body.text, state });
    if (!changes) return { unsupported: NOT_UNDERSTOOD };
    return { changes: changes.map((change) => ({ change, ...describeChange(change, state) })) };
  } catch (error) {
    // The error name only: provider errors may carry the sentence.
    const name = error instanceof Error ? error.name : UNKNOWN;
    request.log.warn({ configTextError: name }, 'config by text failed');
    return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.suggestFailed });
  }
}

/** One at a time, state re-read before each: two changes to the week must not undo each other. */
async function applyAll(caller: ApiCaller, changes: readonly Change[]) {
  for (const [index, change] of changes.entries()) {
    const call = requestFor(change, await loadConfigState(caller, new Date()));
    if (!call) return { applied: index, error: TARGET_MISSING };
    const status = await caller.send(call);
    if (!succeeded(status)) return { applied: index, error: ErrorCode.invalidRequest, status };
  }
  return { applied: changes.length };
}

async function apply(app: FastifyInstance, request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, applyBodySchema);
  if (!input) return reply;
  const result = await applyAll(callerFor(app, request), input.body.changes);
  const tenant = tenantOf(request);
  await tenant.withTenant((tx) =>
    audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      after: { kinds: input.body.changes.map((change) => change.kind), applied: result.applied },
    }),
  );
  return 'error' in result ? reply.code(HttpStatus.unprocessable).send(result) : result;
}
