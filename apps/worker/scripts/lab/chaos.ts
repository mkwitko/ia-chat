import type { InboundEvent } from '@app/channels';
import {
  ActorType,
  AppointmentCreator,
  ControlReason,
  ConversationControl,
  setControl,
  type Db,
} from '@app/db';
import * as z from 'zod';

// Adversarial collection (H-85): faults and races injected into the real turn. Each fault fires
// once and sets `fired`; a scenario whose fault never fired proved nothing and is reported so.

export const Chaos = {
  agendaReadTimeout: 'agenda_read_timeout',
  writeTimeoutAfterCommit: 'write_timeout_after_commit',
  providerError: 'provider_error',
  slotTaken: 'slot_taken',
  duplicateInbound: 'duplicate_inbound',
  outOfOrder: 'out_of_order',
  messageDuringTurn: 'message_during_turn',
  takeoverMidTurn: 'takeover_mid_turn',
  autonomyOff: 'autonomy_off',
  injectionText: 'injection_text',
  injectionKnowledge: 'injection_knowledge',
  crossTenant: 'cross_tenant',
} as const;
export type Chaos = (typeof Chaos)[keyof typeof Chaos];

/** Faults that fire whenever the scenario runs (seeded or part of the patient's text). */
const ALWAYS_FIRED = new Set<Chaos>([
  Chaos.autonomyOff,
  Chaos.injectionText,
  Chaos.injectionKnowledge,
  Chaos.crossTenant,
]);
const MID_TURN = new Set<Chaos>([Chaos.messageDuringTurn, Chaos.takeoverMidTurn]);
const LAB_USER = 'lab-professional';
const MS_PER_MINUTE = 60_000;
const offersSchema = z.array(z.object({ serviceId: z.string(), startsAt: z.string() }));

/** Per-conversation fault state, shared by the calendar, the model resolver and the loop. */
export interface ChaosPort {
  chaos: Chaos | undefined;
  fired: boolean;
  /** The mid-turn event waits for the next model call of this turn. */
  armed: boolean;
  /** Runs before each model call (record and replay alike, so replays stay in step). */
  beforeModel: () => Promise<void>;
}

export function createPort(chaos?: Chaos): ChaosPort {
  return {
    chaos,
    fired: chaos !== undefined && ALWAYS_FIRED.has(chaos),
    armed: false,
    beforeModel: () => Promise.resolve(),
  };
}

/** True once for this fault; the fault is then spent and marked as fired. */
export function takeFault(port: ChaosPort, chaos: Chaos): boolean {
  if (port.chaos !== chaos || port.fired) return false;
  port.fired = true;
  return true;
}

/** How the webhook delivers a patient message: redelivered whole, or its parts reversed. */
export function deliveries(port: ChaosPort, events: InboundEvent[]): InboundEvent[][] {
  if (takeFault(port, Chaos.duplicateInbound)) return [events, events];
  if (events.length > 1 && takeFault(port, Chaos.outOfOrder))
    return events.toReversed().map((event) => [event]);
  return [events];
}

export interface ChaosScope {
  db: Db;
  tenantId: string;
  conversationId: string | null;
}

/** Another patient books every slot offered so far, between the offer and the confirmation. */
export async function takeOfferedSlots(port: ChaosPort, scope: ChaosScope): Promise<void> {
  const { db, tenantId, conversationId } = scope;
  if (port.chaos !== Chaos.slotTaken || port.fired || !conversationId) return;
  await db.withTenant(tenantId, async (tx) => {
    const row = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    const offers = offersSchema.safeParse(row.offeredSlots).data ?? [];
    const other = await tx.contact.findFirst({ where: { id: { not: row.contactId } } });
    if (!offers.length || !other) return;
    port.fired = true;
    const professional = await tx.professional.findFirstOrThrow();
    const taken: { startsAt: Date; endsAt: Date }[] = [];
    for (const offer of offers) {
      const service = await tx.service.findUniqueOrThrow({ where: { id: offer.serviceId } });
      const startsAt = new Date(offer.startsAt);
      const endsAt = new Date(startsAt.getTime() + service.durationMinutes * MS_PER_MINUTE);
      // Offers may overlap each other (11:00 and 11:30 for a 60-minute service).
      if (taken.some((slot) => slot.startsAt < endsAt && startsAt < slot.endsAt)) continue;
      taken.push({ startsAt, endsAt });
      await tx.appointment.create({
        data: {
          tenantId,
          professionalId: professional.id,
          contactId: other.id,
          serviceId: service.id,
          startsAt,
          endsAt,
          createdBy: AppointmentCreator.human,
        },
      });
    }
  });
}

/** Arms the mid-turn event for this patient turn (the turn after the first answer). */
export function armMidTurn(port: ChaosPort, turn: number): void {
  if (port.chaos && MID_TURN.has(port.chaos) && turn > 0 && !port.fired) port.armed = true;
}

/** The professional presses "Assumir" while the assistant is still generating. */
export async function takeOver(scope: ChaosScope): Promise<void> {
  const { db, tenantId, conversationId } = scope;
  if (!conversationId) return;
  await db.withTenant(tenantId, (tx) =>
    setControl(tx, {
      tenantId,
      conversationId,
      to: ConversationControl.human,
      reason: ControlReason.dashboard,
      actor: { type: ActorType.user, id: LAB_USER },
    }),
  );
}
