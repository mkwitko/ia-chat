import { applyBodySchema, templateCard, templateOptions } from '@app/core';
import type { FastifyInstance } from 'fastify';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { parsed } from '../setup/guarded.ts';
import { callerFor } from './caller.ts';
import { loadConfigState } from './state.ts';

// H-291: the ready-made templates of the settings chat. No model runs here, so they cost no
// message of the month and work past its limit; the card is applied by the same /apply.

export const OPTIONS_PATH = '/api/config-by-text/options';
export const PREVIEW_PATH = '/api/config-by-text/preview';

export function registerTemplateRoutes(app: FastifyInstance): void {
  const owner = { preHandler: requireTenant(Permission.featuresManage) };
  app.get(OPTIONS_PATH, owner, async (request) =>
    templateOptions(await loadConfigState(callerFor(app, request), new Date())),
  );
  app.post(PREVIEW_PATH, owner, async (request, reply) => {
    const input = parsed(request, reply, applyBodySchema);
    if (!input) return reply;
    const state = await loadConfigState(callerFor(app, request), new Date());
    const card = templateCard(input.body.changes, state);
    if (!card.reason) return card;
    const refusal = { error: ErrorCode.invalidRequest, reason: card.reason };
    return reply.code(HttpStatus.unprocessable).send(refusal);
  });
}
