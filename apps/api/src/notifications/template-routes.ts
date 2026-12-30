import { CloudApiError, createBusinessClient } from '@app/channels';
import { TemplateKind, decryptToken, defaultText, templateProblems } from '@app/core';
import {
  ChannelKind,
  ChannelStatus,
  SubmitOutcome,
  TEMPLATE_TX,
  TemplateSource,
  cancelPendingTemplate,
  submitTemplateText,
  type Tx,
} from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant, type TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import type { WhatsappSignupDeps } from '../whatsapp/routes.ts';
import { errorCodeOf } from '../whatsapp/steps.ts';
import { templateView } from './template-view.ts';

// H-214: the professional edits the Meta templates that go out after the 24 h window. Each save
// creates a new template at Meta (versioned name); the approved one keeps sending until the new
// one is approved. Only for a connected Cloud API number: the QR code connection sends the text.

const PATH = '/api/notifications/message-templates';
const ENTITY = 'message_templates';
const KINDS = Object.values(TemplateKind);
const PROBLEM_SEPARATOR = ',';
const SUBMIT_FAILED = 'template submission failed';

const bodySchema = z.object({ kind: z.enum(KINDS), text: z.string().nullable() }).strict();
const kindParams = z.object({ kind: z.enum(KINDS) });

export const TemplateErrorCode = {
  invalid: 'invalid_template',
  inReview: 'template_in_review',
  tooSoon: 'template_too_soon',
  duplicate: 'template_duplicate',
  notAvailable: 'template_not_available',
} as const;

async function connectedChannel(tx: Tx) {
  return tx.channel.findFirst({
    where: {
      kind: ChannelKind.cloud_api,
      status: ChannelStatus.connected,
      wabaId: { not: null },
      accessTokenEnc: { not: null },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

async function viewOf(tx: Tx) {
  const channel = await connectedChannel(tx);
  const rows = await tx.messageTemplateVersion.findMany();
  return { available: channel !== null, ...templateView(rows) };
}

export function registerTemplateRoutes(app: FastifyInstance, deps: WhatsappSignupDeps): void {
  const read = { preHandler: requireTenant(Permission.assistantRead) };
  const manage = { preHandler: requireTenant(Permission.assistantManage) };
  app.get(PATH, read, (request) => tenantOf(request).withTenant(viewOf));
  app.put(PATH, manage, (request, reply) => submit(request, reply, deps));
  app.delete(`${PATH}/:kind`, manage, (request, reply) => cancel(request, reply, deps));
}

/** The client with this number's own token, or null (no key to read it). */
function graphOf(deps: WhatsappSignupDeps, stored: string | null) {
  if (!deps.config || !stored) return null;
  const accessToken = decryptToken(stored, deps.config.tokenKey);
  return createBusinessClient({ accessToken, fetch: deps.fetch });
}

async function submit(request: FastifyRequest, reply: FastifyReply, deps: WhatsappSignupDeps) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const reset = body.text === null;
  const text = body.text?.trim() ?? defaultText(body.kind);
  const problems = reset ? [] : templateProblems(body.kind, text);
  if (problems.length > 0)
    return reply.code(HttpStatus.unprocessable).send({
      error: TemplateErrorCode.invalid,
      reason: problems.join(PROBLEM_SEPARATOR),
      problems,
      kind: body.kind,
    });
  try {
    const result = await tenant.withTenant(
      (tx) => submitIn(tx, { tenant, deps, kind: body.kind, text, reset }),
      TEMPLATE_TX,
    );
    if ('refusal' in result) return await reply.code(result.refusal).send({ error: result.error });
    return result;
  } catch (error) {
    request.log.warn({ tenantId: tenant.tenantId, code: errorCodeOf(error) }, SUBMIT_FAILED);
    return reply
      .code(HttpStatus.badGateway)
      .send({ error: ErrorCode.whatsappFailed, meta: metaCode(error) });
  }
}

interface Submit {
  tenant: TenantContext;
  deps: WhatsappSignupDeps;
  kind: TemplateKind;
  text: string;
  reset: boolean;
}

/** The new view, or the refusal (status and error code) when nothing was sent to Meta. */
async function submitIn(tx: Tx, { tenant, deps, kind, text, reset }: Submit) {
  const channel = await connectedChannel(tx);
  const graph = graphOf(deps, channel?.accessTokenEnc ?? null);
  if (!channel?.wabaId || !graph)
    return { refusal: HttpStatus.conflict, error: TemplateErrorCode.notAvailable };
  const outcome = await submitTemplateText(tx, {
    tenantId: tenant.tenantId,
    wabaId: channel.wabaId,
    kind,
    text,
    source: reset ? TemplateSource.system : TemplateSource.user,
    graph,
    now: new Date(),
  });
  if (outcome === SubmitOutcome.pending)
    return { refusal: HttpStatus.conflict, error: TemplateErrorCode.inReview };
  if (outcome === SubmitOutcome.duplicate)
    return { refusal: HttpStatus.conflict, error: TemplateErrorCode.duplicate };
  if (outcome === SubmitOutcome.rateLimited)
    return { refusal: HttpStatus.tooManyRequests, error: TemplateErrorCode.tooSoon };
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: tenant.tenantId,
    action: AuditAction.update,
    before: { kind },
    after: { kind, reset },
  });
  return viewOf(tx);
}

const metaCode = (error: unknown) => (error instanceof CloudApiError ? error.code : undefined);

async function cancel(request: FastifyRequest, reply: FastifyReply, deps: WhatsappSignupDeps) {
  const params = kindParams.safeParse(request.params);
  if (!params.success)
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => {
    const channel = await connectedChannel(tx);
    const graph = graphOf(deps, channel?.accessTokenEnc ?? null);
    if (!channel?.wabaId || !graph)
      return reply.code(HttpStatus.conflict).send({ error: TemplateErrorCode.notAvailable });
    const count = await cancelPendingTemplate(tx, {
      kind: params.data.kind,
      wabaId: channel.wabaId,
      graph,
      now: new Date(),
    });
    if (count === 0) return reply.code(HttpStatus.notFound).send({ error: ErrorCode.notFound });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.remove,
      before: { kind: params.data.kind },
      after: { kind: params.data.kind, cancelled: true },
    });
    return viewOf(tx);
  });
}
