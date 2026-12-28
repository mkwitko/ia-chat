import { Task, type AiGateway } from '@app/ai';
import {
  applyBodySchema,
  chatTips,
  ChangeKind,
  isVisitChange,
  requestFor,
  type Change,
} from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { requireConfigChat, type ChatTask } from '../billing/config-chat-gate.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';
import { callerFor, loadGaps, succeeded, type ApiCaller } from './caller.ts';
import { loadConfigState } from './state.ts';
import { chatTurn } from './chat.ts';
import { freeTimesOf } from './visits.ts';
import { ChatRole } from './instructions.ts';
import { note, registerFeedbackRoutes } from './feedback-routes.ts';
import { CHAT_ENTITY, Outcome, tipSignals } from './signals.ts';

// H-276 (owner, 28/12/2026; was "Configurar falando", H-109): the settings chat. GET /gaps lists
// what is missing; POST /chat answers and prepares changes, writing nothing; POST /transcribe turns
// speech into text; POST /apply runs each change through the route its normal form uses. Owner
// only (permission `features`). The conversation is not stored: it lives in the owner's screen.

export const GAPS_PATH = '/api/config-by-text/gaps';
export const CHAT_PATH = '/api/config-by-text/chat';
export const TRANSCRIBE_PATH = '/api/config-by-text/transcribe';
export const APPLY_PATH = '/api/config-by-text/apply';
const UNKNOWN = 'unknown';
const TARGET_MISSING = 'target_missing';
const TIME_TAKEN = 'time_taken';
const BUSY = 'busy';

const BASE64 = 'base64';
const MAX_MESSAGE = 1_000;
const MAX_LINES = 30;
/** About two minutes of speech from a phone, in base64. */
const MAX_AUDIO = 4_000_000;
const BODY_SLACK = 1_000;

const lineSchema = z
  .object({ role: z.enum(ChatRole), text: z.string().trim().min(1).max(MAX_MESSAGE) })
  .strict();
const chatSchema = z
  .object({
    messages: z
      .array(lineSchema)
      .min(1)
      .max(MAX_LINES)
      .refine((lines) => lines.at(-1)?.role === ChatRole.owner),
  })
  .strict();
const audioSchema = z.object({ audio: z.base64().min(1).max(MAX_AUDIO) }).strict();

export function registerConfigTextRoutes(
  app: FastifyInstance,
  deps: { gateway: AiGateway | undefined },
): void {
  const owner = { preHandler: requireTenant(Permission.featuresManage) };
  const ai = (task: ChatTask) => ({
    preHandler: requireConfigChat(Permission.featuresManage, task),
  });
  app.get(GAPS_PATH, owner, (request) => gaps(app, request));
  app.post(CHAT_PATH, ai(Task.configText), (request, reply) =>
    chat({ app, ...deps }, request, reply),
  );
  const speech = { ...ai(Task.transcribe), bodyLimit: MAX_AUDIO + BODY_SLACK };
  app.post(TRANSCRIBE_PATH, speech, (request, reply) => transcribe(deps.gateway, request, reply));
  app.post(APPLY_PATH, owner, (request, reply) => apply(app, request, reply));
  registerFeedbackRoutes(app);
}

async function gaps(app: FastifyInstance, request: FastifyRequest) {
  const state = await loadConfigState(callerFor(app, request), new Date());
  const now = new Date();
  const [missing, signals] = await Promise.all([
    loadGaps(request, state),
    tenantOf(request).withTenant((tx) => tipSignals(tx, now)),
  ]);
  return { gaps: missing, tips: chatTips(signals, state) };
}

async function chat(
  { app, gateway }: { app: FastifyInstance; gateway: AiGateway | undefined },
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const input = parsed(request, reply, chatSchema);
  if (!input) return reply;
  if (!gateway) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.suggestOff });
  const { tenantId } = input.tenant;
  const caller = callerFor(app, request);
  const state = await loadConfigState(caller, new Date());
  const missing = await loadGaps(request, state);
  try {
    const { messages: lines } = input.body;
    const { refused, ...answer } = await chatTurn({
      gateway,
      tenantId,
      state,
      gaps: missing,
      lines,
      free: freeTimesOf(caller, state.timezone),
    });
    if (refused.length > 0) await note(input.tenant, { outcome: Outcome.refused, kinds: refused });
    return answer;
  } catch (error) {
    return failed(request, reply, error);
  }
}

/** The owner speaks instead of typing: the text comes back to the field; the audio is not kept. */
async function transcribe(
  gateway: AiGateway | undefined,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const input = parsed(request, reply, audioSchema);
  if (!input) return reply;
  if (!gateway) return reply.code(HttpStatus.unavailable).send({ error: ErrorCode.suggestOff });
  const audio = Buffer.from(input.body.audio, BASE64);
  try {
    const { text } = await gateway.transcribe({ tenantId: input.tenant.tenantId, audio });
    return { text: text.trim().slice(0, MAX_MESSAGE) };
  } catch (error) {
    return failed(request, reply, error);
  }
}

function failed(request: FastifyRequest, reply: FastifyReply, error: unknown) {
  // The error name only: provider errors may carry the owner's words.
  const name = error instanceof Error ? error.name : UNKNOWN;
  request.log.warn({ configTextError: name }, 'config chat failed');
  return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.suggestFailed });
}

/** 409: the time was taken since the card, or the thing is in use or in review at Meta. */
const conflictOf = (change: Change): string => (isVisitChange(change) ? TIME_TAKEN : BUSY);

/**
 * One at a time, state re-read before each: two changes to the week must not undo each other.
 * A client mark and an appointment read nothing from it: thirty do not re-read it thirty times.
 */
async function applyAll(caller: ApiCaller, changes: readonly Change[]) {
  let state = await loadConfigState(caller, new Date());
  for (const [index, change] of changes.entries()) {
    if (index > 0 && change.kind !== ChangeKind.clientMark && !isVisitChange(change))
      state = await loadConfigState(caller, new Date());
    const call = requestFor(change, state);
    if (!call) return { applied: index, error: TARGET_MISSING };
    const status = await caller.send(call);
    const error = status === HttpStatus.conflict ? conflictOf(change) : ErrorCode.invalidRequest;
    if (!succeeded(status)) return { applied: index, error, status };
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
      entity: CHAT_ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      after: { kinds: input.body.changes.map((change) => change.kind), applied: result.applied },
    }),
  );
  return 'error' in result ? reply.code(HttpStatus.unprocessable).send(result) : result;
}
