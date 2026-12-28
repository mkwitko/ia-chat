import * as z from 'zod';

// H-289: conversations and charges, part of the union in change.ts. Who it is about is found by
// the code (talk-changes.ts). A reply is a real WhatsApp message: the card shows its exact text.

const MAX_REPLY = 4_096; // same as POST /api/conversations/:id/messages
const MAX_CHARGE_CENTS = 100_000_00;
const MAX_DESCRIPTION = 200;
const MAX_DOCUMENT = 32;
const conversationId = z.uuid();

export const TALK_CHANGES = [
  z.object({
    kind: z.literal('talk_reply'),
    conversationId,
    text: z.string().trim().min(1).max(MAX_REPLY),
  }),
  /** "Assumir"; `personal` also marks the contact, whom the assistant then never answers. */
  z.object({ kind: z.literal('talk_take'), conversationId, personal: z.boolean() }),
  z.object({ kind: z.literal('talk_return'), conversationId }),
  z.object({
    kind: z.literal('charge_add'),
    contactId: z.uuid(),
    amountCents: z.int().positive().max(MAX_CHARGE_CENTS),
    description: z.string().trim().min(1).max(MAX_DESCRIPTION),
    dueDate: z.iso.date(),
    /** Typed by the owner in the card, never in the conversation: it does not reach the model. */
    patientDocument: z.string().max(MAX_DOCUMENT).optional(),
  }),
  z.object({ kind: z.literal('charge_cancel'), chargeId: z.uuid() }),
] as const;
export type TalkChange = z.infer<(typeof TALK_CHANGES)[number]>;
export type TalkKind = TalkChange['kind'];

const TALK_KINDS: ReadonlySet<string> = new Set(
  TALK_CHANGES.map((schema) => schema.shape.kind.value),
);
export const isTalkChange = <T extends { kind: string }>(
  change: T,
): change is T & { kind: TalkKind } => TALK_KINDS.has(change.kind);
