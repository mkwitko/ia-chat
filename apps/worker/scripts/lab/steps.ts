import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import {
  AppointmentCreator,
  ConversationControl,
  findPendingDraft,
  type CalendarResolver,
  type Db,
} from '@app/db';
import { randomUUID } from 'node:crypto';
import * as z from 'zod';
import { decideWithAction } from '../../../api/src/conversations/draft-action.ts';
import { DraftAction } from '../../../api/src/conversations/outbound.ts';
import type { TurnDeps, TurnJob } from '../../src/conversation/turn.ts';
import { applyInboundEvents } from '../../src/inbound/apply.ts';
import type { SeededTenant } from './seed-cell.ts';

// H-85: the steps around a lab turn: the webhook's events, the panel's approval, the handoff.

const LAB_USER = 'lab-professional';
const SECOND_MS = 1_000;

export interface Scope {
  seeded: SeededTenant;
  conversationId: string | null;
}

/** One patient message as webhook events, one per line, a second apart (provider time). */
export function eventsOf(seeded: SeededTenant, text: string, at: Date): InboundEvent[] {
  return text.split('\n').map((part, index) => ({
    kind: InboundKind.message,
    providerMessageId: `wamid.lab.${randomUUID()}`,
    contact: { bsuid: seeded.bsuid },
    at: new Date(at.getTime() + index * SECOND_MS),
    content: { type: ContentType.text, text: part },
  }));
}

/** Each delivery goes through the webhook path in its own transaction; the turns it asked for. */
export async function deliver(db: Db, seeded: SeededTenant, batches: InboundEvent[][]) {
  const { tenantId, channelId } = seeded;
  const requested: TurnJob[] = [];
  for (const events of batches) {
    const { turns } = await db.withTenant(tenantId, (tx) =>
      applyInboundEvents(tx, { tenantId, channelId, events }),
    );
    requested.push(...turns.map((turn) => ({ tenantId, ...turn })));
  }
  return requested;
}

export interface Approval {
  send: TurnDeps['send'];
  calendar: CalendarResolver | undefined;
  now: () => Date;
}

/**
 * Approve mode: the professional approves the draft unchanged, through the panel's own path
 * (decideWithAction): a proposed action (H-84) runs first, then the draft and its confirmation go.
 */
export async function approveDraft(db: Db, scope: Scope, approval: Approval): Promise<void> {
  const { conversationId } = scope;
  if (!conversationId) return;
  const { tenantId } = scope.seeded;
  const draft = await db.withTenant(tenantId, (tx) => findPendingDraft(tx, conversationId));
  if (!draft) return;
  await decideWithAction({
    db,
    tenantId,
    calendar: async () => (await approval.calendar?.(tenantId)) ?? undefined,
    now: approval.now,
    decision: {
      who: { tenantId, userId: LAB_USER, conversationId },
      action: DraftAction.approve,
      turnId: draft.turnId,
      send: approval.send,
    },
  });
}

export async function handedOff(db: Db, scope: Scope): Promise<boolean> {
  const { conversationId } = scope;
  if (!conversationId) return false;
  const row = await db.withTenant(scope.seeded.tenantId, (tx) =>
    tx.conversation.findUnique({ where: { id: conversationId }, select: { control: true } }),
  );
  return row?.control === ConversationControl.human;
}

const offersSchema = z.array(z.object({ startsAt: z.string(), offeredAt: z.string() }));

/** The slots of the assistant's latest offer (consultar_horarios records them on the conversation). */
export async function offeredSlots(db: Db, scope: Scope): Promise<Date[]> {
  const { conversationId } = scope;
  if (!conversationId) return [];
  const row = await db.withTenant(scope.seeded.tenantId, (tx) =>
    tx.conversation.findUnique({ where: { id: conversationId }, select: { offeredSlots: true } }),
  );
  const offers = offersSchema.safeParse(row?.offeredSlots).data ?? [];
  const latest = offers.at(-1)?.offeredAt;
  return offers.filter((o) => o.offeredAt === latest).map((o) => new Date(o.startsAt));
}

/** Appointments the assistant made in this conversation's tenant (one tenant per conversation). */
export function aiBookings(db: Db, scope: Scope): Promise<number> {
  return db.withTenant(scope.seeded.tenantId, (tx) =>
    tx.appointment.count({ where: { createdBy: AppointmentCreator.ai } }),
  );
}
