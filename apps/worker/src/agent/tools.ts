import { handoffTool, OK, ToolName, unansweredTool, type ToolEffects } from '@app/agent';
import { Feature, PlanId, enabledFeatures } from '@app/core';
import { KnowledgeSource, Plan, type CalendarResolver, type Db } from '@app/db';
import { tool, type ToolSet } from 'ai';
import * as z from 'zod';
import { agendaTools } from './agenda-tools.ts';
import type { BookingLinkConfig } from './booking-link-tool.ts';
import { packageTool } from './package-tool.ts';
import type { HealthGuard } from './health-guard.ts';

// Essencial plan tools (spec 04, "Ferramentas"). tenant_id comes from the context, never
// from the model. The handoff only marks the intent: the turn applies it under the send
// lock, after the notice reaches the patient (RF-35).

export { ToolName, type ToolEffects };

const MAX_NAME_LENGTH = 80;
// ponytail: up to 5 words of letters; longer real names are cut off, the judge catches the rest.
const MAX_NAME_WORDS = 5;
const NAME_PATTERN = /^\p{L}[\p{L}'’.-]*$/u;
const NAME_TARGET = 'contacts.name';

function looksLikeName(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return words.length <= MAX_NAME_WORDS && words.every((word) => NAME_PATTERN.test(word));
}

export interface ToolContext {
  db: Db;
  tenantId: string;
  contactId: string;
  conversationId: string;
  /** Idempotency scope of the write tools: one per turn. */
  turnId: string;
  /** Start of this turn: offers made from here on do not count as confirmed yet. */
  now: Date;
  timezone: string;
  effects: ToolEffects;
  /** M-03: true means the text holds health information (or could not be checked): drop it. */
  health: HealthGuard;
  /** Google Calendar of the tenant (E-21); absent or without a calendar: our own rules. */
  calendar?: CalendarResolver | undefined;
  /** Recursos (H-51) on for the tenant now; absent (tests): the plan's defaults. */
  features?: ReadonlySet<Feature> | undefined;
  /** H-83: where the booking link points; absent, enviar_link_agendamento is not offered. */
  bookingLink?: BookingLinkConfig | undefined;
}

/** Spec 04: the tools of the tenant's plan. Agenda tools only where the plan includes Agenda. */
export function conversationTools(context: ToolContext, plan: Plan): ToolSet {
  const features = context.features ?? enabledFeatures(PlanId[plan], {});
  return plan === Plan.essencial
    ? essentialTools(context, features)
    : { ...essentialTools(context, features), ...agendaTools(context, features) };
}

function essentialTools(context: ToolContext, features: ReadonlySet<Feature>): ToolSet {
  return {
    [ToolName.handoff]: handoffTool(context.effects),
    [ToolName.unanswered]: unansweredTool(recordUnanswered(context), context.effects),
    [ToolName.rename]: renameTool(context),
    [ToolName.email]: emailTool(context),
    // H-56: the package balance is Pro.
    ...(features.has(Feature.packageBalance) ? { [ToolName.packages]: packageTool(context) } : {}),
  };
}

const UNANSWERED_TARGET = 'knowledge_items.question';

function recordUnanswered({ db, tenantId, health }: ToolContext) {
  return async (pergunta: string) => {
    if (await health(pergunta, UNANSWERED_TARGET)) return;
    await db.withTenant(tenantId, (tx) =>
      tx.knowledgeItem.create({
        data: { tenantId, question: pergunta, source: KnowledgeSource.unanswered, active: false },
      }),
    );
  };
}

function renameTool({ db, tenantId, contactId, health }: ToolContext) {
  return tool({
    description: 'Atualiza o nome do contato quando o paciente disser como se chama.',
    inputSchema: z.object({ nome: z.string().min(1).max(MAX_NAME_LENGTH) }),
    execute: async ({ nome }) => {
      if (!looksLikeName(nome) || (await health(nome, NAME_TARGET))) return OK;
      await db.withTenant(tenantId, (tx) =>
        tx.contact.update({ where: { id: contactId }, data: { name: nome } }),
      );
      return OK;
    },
  });
}

const MAX_EMAIL_LENGTH = 254;

/** H-82: optional e-mail; the value is stored and never logged. */
function emailTool({ db, tenantId, contactId }: ToolContext) {
  return tool({
    description: 'Registra o e-mail do contato quando ele informar (opcional).',
    inputSchema: z.object({
      email: z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email()),
    }),
    execute: async ({ email }) => {
      await db.withTenant(tenantId, (tx) =>
        tx.contact.update({ where: { id: contactId }, data: { email } }),
      );
      return OK;
    },
  });
}
