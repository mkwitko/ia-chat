import {
  ANSWER_LINE,
  AUTO_MESSAGE_DEFAULTS,
  AUTO_MESSAGE_PLACEHOLDERS,
  AutoMessageKind,
  AutoTextProblem,
  MessageTemplates,
  OPT_OUT_LINE,
  ReminderButton,
  ReturnAlertTemplate,
  SYSTEM_LINE_EXAMPLES,
  autoTextProblem,
  commonKindOf,
  readAutoMessages,
  renderTemplate,
  returningKindOf,
  type AutoMessages,
} from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { parsed, tenantOf } from '../setup/guarded.ts';

// H-212: the free text the assistant sends inside the 24 h window, editable per message. Outside
// the window the approved template goes out, so the view also carries that text (null: the
// message goes only inside the window).

const PATH = '/api/notifications/auto-messages';
const ENTITY = 'auto_messages';
const KINDS = Object.values(AutoMessageKind);

/** Fictitious values, only to show the patient's text. */
const EXAMPLE_VALUES = {
  nome: 'Ana',
  servico: 'Consulta',
  data: '15/03/2027',
  hora: '14:30',
  local: 'Rua das Flores, 100. Toque a campainha',
  endereco: 'Rua das Flores, 100',
  consultorio: 'Espaço Vida',
} as const;
const EXAMPLE_PARAMS = [
  EXAMPLE_VALUES.servico,
  EXAMPLE_VALUES.data,
  EXAMPLE_VALUES.hora,
  EXAMPLE_VALUES.local,
] as const;
const TEMPLATE_PARAMS = {
  returnAlert: [EXAMPLE_VALUES.nome, EXAMPLE_VALUES.servico, EXAMPLE_VALUES.consultorio],
} as const;

const OUTSIDE: Partial<Record<AutoMessageKind, string>> = {
  confirmation: renderTemplate(MessageTemplates.confirmation, EXAMPLE_PARAMS),
  reminder: renderTemplate(MessageTemplates.reminder, EXAMPLE_PARAMS),
  riskReminder: renderTemplate(MessageTemplates.riskReminder, EXAMPLE_PARAMS),
  returnAlert: renderTemplate(ReturnAlertTemplate, TEMPLATE_PARAMS.returnAlert),
};
const BUTTONS: Partial<Record<AutoMessageKind, readonly string[]>> = {
  reminder: [ReminderButton.confirm, ReminderButton.reschedule],
  riskReminder: [ReminderButton.confirm, ReminderButton.reschedule],
};
const ANSWERS: ReadonlySet<AutoMessageKind> = new Set([
  AutoMessageKind.reminder,
  AutoMessageKind.riskReminder,
]);
const OPT_OUT: ReadonlySet<AutoMessageKind> = new Set([
  AutoMessageKind.returnAlert,
  AutoMessageKind.reviewRequest,
]);

const bodySchema = z.object({ kind: z.enum(KINDS), text: z.string().nullable() }).strict();

function viewOf(stored: AutoMessages) {
  return {
    examples: EXAMPLE_VALUES,
    messages: KINDS.map((kind) => messageView(kind, stored)),
  };
}

function messageView(kind: AutoMessageKind, stored: AutoMessages) {
  const common = commonKindOf(kind);
  const inherited = common === kind ? undefined : stored[common];
  return {
    kind,
    custom: stored[kind] ?? null,
    /** H-281: without a text for existing clients, they get the common one. */
    defaultText: inherited ?? AUTO_MESSAGE_DEFAULTS[kind],
    placeholders: AUTO_MESSAGE_PLACEHOLDERS[kind],
    outsideText: OUTSIDE[kind] ?? null,
    /** H-281: the same message for who is already a client, and the way back. */
    returningKind: returningKindOf(kind),
    commonKind: common === kind ? null : common,
    buttons: BUTTONS[common] ?? null,
    /** Appended by the system after the text; not editable. */
    answerLine: ANSWERS.has(common) ? ANSWER_LINE : (SYSTEM_LINE_EXAMPLES[kind] ?? null),
    optOutLine: OPT_OUT.has(kind) ? OPT_OUT_LINE : null,
  };
}

async function storedIn(tx: Tx, tenantId: string): Promise<AutoMessages> {
  const row = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { autoMessages: true },
  });
  return readAutoMessages(row.autoMessages);
}

export function registerAutoMessageRoutes(app: FastifyInstance): void {
  app.get(PATH, { preHandler: requireTenant(Permission.assistantRead) }, read);
  app.put(PATH, { preHandler: requireTenant(Permission.assistantManage) }, save);
}

function read(request: FastifyRequest) {
  const tenant = tenantOf(request);
  return tenant.withTenant(async (tx) => viewOf(await storedIn(tx, tenant.tenantId)));
}

async function save(request: FastifyRequest, reply: FastifyReply) {
  const input = parsed(request, reply, bodySchema);
  if (!input) return reply;
  const { tenant, body } = input;
  const text = body.text?.trim() ?? null;
  const problem: AutoTextProblem | null = text === null ? null : autoTextProblem(body.kind, text);
  if (problem)
    return reply
      .code(HttpStatus.unprocessable)
      .send({ error: ErrorCode.invalidText, reason: problem, kind: body.kind });
  return tenant.withTenant(async (tx) => {
    const before = await storedIn(tx, tenant.tenantId);
    const rest = Object.fromEntries(Object.entries(before).filter(([kind]) => kind !== body.kind));
    const after: AutoMessages = text === null ? rest : { ...rest, [body.kind]: text };
    await tx.tenant.update({ where: { id: tenant.tenantId }, data: { autoMessages: after } });
    await audit(tx, tenant, {
      entity: ENTITY,
      entityId: tenant.tenantId,
      action: AuditAction.update,
      before: { kind: body.kind, text: before[body.kind] ?? null },
      after: { kind: body.kind, text },
    });
    return viewOf(after);
  });
}
