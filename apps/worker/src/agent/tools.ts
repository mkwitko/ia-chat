import { handoffTool, OK, ToolName, unansweredTool, type ToolEffects } from '@app/agent';
import { Feature, PlanId, enabledFeatures, type PreregField } from '@app/core';
import { KnowledgeSource, Plan, type CalendarResolver, type Db } from '@app/db';
import { tool, type ToolSet } from 'ai';
import * as z from 'zod';
import { agendaTools } from './agenda-tools.ts';
import { cancelHandoffGuard } from './appointment-tools.ts';
import type { BookingLinkConfig } from './booking-link-tool.ts';
import {
  looksLikeName,
  MAX_NAME_LENGTH,
  NAME_NOT_SAID,
  NAME_TARGET,
  nameScene,
  selfIdentified,
} from './contact-name.ts';
import { paymentLinkTools, type PaymentLinkConfig } from './payment-link-tool.ts';
import { preregistrationTool } from './preregistration.ts';
import { discountTool } from './discount-tool.ts';
import { factTool } from './fact-tool.ts';
import { packageTool } from './package-tool.ts';
import type { HealthGuard } from './health-guard.ts';
import { TURN_CHANGED, writeInTurn } from './turn-guard.ts';
import type { OpenRequestJudge } from './open-request.ts';
import type { SlotChoiceJudge } from './slot-choice.ts';
import { nothingPending } from './side-request.ts';
import { guardWithdrawal } from './tool-policy.ts';
import { recordToolCalls } from './record-tools.ts';

// Conversation tools (spec 04, "Ferramentas"). tenant_id comes from the context, never
// from the model. The handoff only marks the intent: the turn applies it under the send
// lock, after the notice reaches the patient (RF-35).

export { ToolName, type ToolEffects };

export interface ToolContext {
  db: Db;
  tenantId: string;
  contactId: string;
  conversationId: string;
  /** Idempotency scope of the write tools: one per turn. */
  turnId: string;
  /** turn_version this turn runs for: every write re-checks it before committing (spec 03). */
  turnVersion: number;
  /** Start of this turn: offers made from here on do not count as confirmed yet. */
  now: Date;
  timezone: string;
  effects: ToolEffects;
  /** M-03: true means the text holds health information (or could not be checked): drop it. */
  health: HealthGuard;
  /** H-295: whether a request is still open after a booking; absent: the word rules decide. */
  openRequest?: OpenRequestJudge | undefined;
  /** H-297: did these words choose this slot? Absent: the word rules alone. */
  slotChoice?: SlotChoiceJudge | undefined;
  /** Google Calendar of the tenant (E-21); absent or without a calendar: our own rules. */
  calendar?: CalendarResolver | undefined;
  /** Recursos (H-51) on for the tenant now; absent (tests): the plan's defaults. */
  features?: ReadonlySet<Feature> | undefined;
  /** H-83: where the booking link points; absent, enviar_link_agendamento is not offered. */
  bookingLink?: BookingLinkConfig | undefined;
  /** H-210 (E): set only while the payment account is approved; absent, enviar_link_pagamento is not offered. */
  paymentLink?: PaymentLinkConfig | undefined;
  /** H-110: the fields the owner lets the assistant record; absent or empty: no pre-registration. */
  preregistration?: readonly PreregField[] | undefined;
  /** H-84, approve mode: effect tools record a proposal on the draft instead of writing. */
  proposeOnly?: boolean | undefined;
}

/**
 * Spec 04: the tools of the turn. Every plan books, moves and cancels (owner, 08/12/2026, H-116);
 * what the plan changes is the Recursos inside them. Closed now and "next business day only"
 * (H-70): no agenda tools, only the essentials.
 */
export function conversationTools(
  context: ToolContext,
  { plan, nextDayOnly = false }: { plan: Plan; nextDayOnly?: boolean },
): ToolSet {
  const features = context.features ?? enabledFeatures(PlanId[plan], {});
  const tools = nextDayOnly
    ? essentialTools(context, features)
    : { ...essentialTools(context, features), ...agendaTools(context, features) };
  return recordToolCalls(context, guardWithdrawal(context, tools));
}

function essentialTools(context: ToolContext, features: ReadonlySet<Feature>): ToolSet {
  return {
    [ToolName.handoff]: handoffTool(context.effects, cancelHandoffGuard(context)),
    [ToolName.unanswered]: unansweredTool(recordUnanswered(context), context.effects, () =>
      nothingPending(context),
    ),
    [ToolName.rename]: renameTool(context),
    [ToolName.email]: emailTool(context),
    [ToolName.preference]: factTool(context), // JOR-03 (H-127)
    ...paymentLinkTools(context, context.paymentLink),
    // H-110: Consultório; only the fields the owner chose.
    ...(features.has(Feature.patientPreregistration) && context.preregistration?.length
      ? { [ToolName.preregistration]: preregistrationTool(context, context.preregistration) }
      : {}),
    // H-56, H-116: the package balance is Consultório and above.
    ...(features.has(Feature.packageBalance) ? { [ToolName.packages]: packageTool(context) } : {}),
    // H-112: the discounts the owner registered (Consultório); the reply may state only these.
    ...(features.has(Feature.serviceDiscounts)
      ? { [ToolName.discounts]: discountTool(context) }
      : {}),
  };
}

const UNANSWERED_TARGET = 'knowledge_items.question';

function recordUnanswered(context: ToolContext) {
  const { tenantId, health } = context;
  return async (pergunta: string) => {
    if (await health(pergunta, UNANSWERED_TARGET)) return;
    await writeInTurn(context, (tx) =>
      tx.knowledgeItem.create({
        data: { tenantId, question: pergunta, source: KnowledgeSource.unanswered, active: false },
      }),
    );
  };
}

function renameTool(context: ToolContext) {
  const { contactId, health } = context;
  return tool({
    description: 'Atualiza o nome do contato quando o paciente disser como se chama.',
    inputSchema: z.object({ nome: z.string().min(1).max(MAX_NAME_LENGTH) }),
    execute: async ({ nome }) => {
      if (!looksLikeName(nome) || (await health(nome, NAME_TARGET))) return OK;
      // H-118, H-122: only a name the person gave as their own.
      if (!selfIdentified(nome, (await nameScene(context)).messages)) return NAME_NOT_SAID;
      // H-181: the name is already the contact's: nothing to write.
      if (await sameName(context, nome)) return OK;
      const written = await writeInTurn(context, (tx) =>
        tx.contact.update({ where: { id: contactId }, data: { name: nome } }),
      );
      return written ? OK : TURN_CHANGED;
    },
  });
}

async function sameName({ db, tenantId, contactId }: ToolContext, nome: string): Promise<boolean> {
  const contact = await db.withTenant(tenantId, (tx) =>
    tx.contact.findFirst({ where: { id: contactId }, select: { name: true } }),
  );
  return contact?.name === nome;
}

const MAX_EMAIL_LENGTH = 254;

/** H-82: optional e-mail; the value is stored and never logged. */
function emailTool(context: ToolContext) {
  const { contactId } = context;
  return tool({
    description: 'Registra o e-mail do contato quando ele informar (opcional).',
    inputSchema: z.object({
      email: z.string().trim().toLowerCase().max(MAX_EMAIL_LENGTH).pipe(z.email()),
    }),
    execute: async ({ email }) => {
      const written = await writeInTurn(context, (tx) =>
        tx.contact.update({ where: { id: contactId }, data: { email } }),
      );
      return written ? OK : TURN_CHANGED;
    },
  });
}
