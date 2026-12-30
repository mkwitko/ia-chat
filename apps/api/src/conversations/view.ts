import {
  CONTROL_CHANGED_ACTION,
  ConversationControl,
  findPendingDraft,
  CLIENT_UPSET_ACTION,
  LOOKS_PERSONAL_ACTION,
  MessageAuthor,
  TurnState,
  type MessageType,
  type PendingDraft,
  type Tx,
} from '@app/db';
import { draftActionLabel, proposalSchema } from '@app/agent';
import { MediaState, readMediaInfo } from '@app/core';
import * as z from 'zod';
import { HandoffReason, handoffReasonOf } from './handoff-reason.ts';
import { Author, InboxState, stateOf } from './inbox-state.ts';
import { mediaUrl } from './media-route.ts';

export { Author, InboxState, stateOf };

// Spec 10, "Conversas": who has the conversation, in words the professional uses.

const AUTHOR_BY_COLUMN: Readonly<Record<MessageAuthor, Author>> = {
  [MessageAuthor.patient]: Author.patient,
  [MessageAuthor.ai]: Author.assistant,
  [MessageAuthor.human]: Author.professional,
  [MessageAuthor.system]: Author.system,
};

const LIST_LIMIT = 100;
const PREVIEW_CHARS = 140;
const AUDIT_ENTITY = 'conversation';
const SHOWN_AUDIT = [CONTROL_CHANGED_ACTION, LOOKS_PERSONAL_ACTION, CLIENT_UPSET_ACTION];

export interface MessageView {
  id: string;
  author: Author;
  type: MessageType;
  text: string | null;
  /** Audio, image or document: the panel opens it through MEDIA_PATH once stored. */
  media: { state: MediaState; mime: string; url: string | null } | null;
  at: Date;
  /** E-24b: from the coexistence history; read-only context. */
  imported: boolean;
  /** The owner wrote it in the WhatsApp Business app ("Você (celular)"). */
  sentFromPhone: boolean;
  /** H-34: text and media were erased by the retention job. */
  redacted: boolean;
  /** H-271: its author deleted it on WhatsApp; the assistant no longer reads it. */
  deleted: boolean;
  /** H-271: the text corrects an earlier message. */
  edited: boolean;
}

export interface ConversationSummary {
  id: string;
  contactId: string;
  /** H-221: the professional marked the contact personal. */
  personal: boolean;
  name: string | null;
  phone: string | null;
  control: ConversationControl;
  state: InboxState;
  handoffReason: HandoffReason | null;
  unreadCount: number;
  lastMessage: {
    author: Author;
    type: MessageType;
    text: string | null;
    redacted: boolean;
    at: Date;
  } | null;
}

const NEEDS_YOU: ReadonlySet<InboxState> = new Set([
  InboxState.awaitingApproval,
  InboxState.needsYou,
]);

const URGENT_RANK = 2;
const rank = (item: ConversationSummary) =>
  item.handoffReason === HandoffReason.urgent ? URGENT_RANK : Number(NEEDS_YOU.has(item.state));

function preview(last: MessageRow, author: Author): ConversationSummary['lastMessage'] {
  const text = last.text?.slice(0, PREVIEW_CHARS) ?? null;
  return { author, type: last.type, text, redacted: last.redactedAt !== null, at: last.createdAt };
}

/** Urgent first, then needs-you, then the most recent. */
export async function listConversations(tx: Tx): Promise<ConversationSummary[]> {
  const rows = await tx.conversation.findMany({
    where: { contact: { erasedAt: null } },
    orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    take: LIST_LIMIT,
    include: { contact: true, messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
  });
  const drafts = await tx.turn.findMany({
    where: { state: TurnState.draft, conversationId: { in: rows.map((row) => row.id) } },
    select: { conversationId: true, version: true },
  });
  const summaries = rows.map((row) => {
    const last = row.messages[0];
    const lastAuthor = last ? AUTHOR_BY_COLUMN[last.author] : null;
    const hasDraft =
      row.control === ConversationControl.ai &&
      drafts.some((d) => d.conversationId === row.id && d.version === row.turnVersion);
    const state = stateOf({ control: row.control, hasDraft, lastAuthor });
    return {
      id: row.id,
      contactId: row.contactId,
      personal: row.contact.personal,
      name: row.contact.name,
      phone: row.contact.phoneE164,
      control: row.control,
      state,
      handoffReason: handoffReasonOf({ ...row, needsYou: state === InboxState.needsYou }),
      unreadCount: row.unreadCount,
      lastMessage: last && lastAuthor ? preview(last, lastAuthor) : null,
    } satisfies ConversationSummary;
  });
  // Array.sort is stable: the recency order above is kept inside each group.
  return summaries.sort((a, b) => rank(b) - rank(a));
}

const DETAIL_MESSAGES = 200;

/** `url` is the media route (a redirect to a signed R2 URL); only once the file is stored. */
function mediaView(media: unknown, url: string): MessageView['media'] {
  const info = readMediaInfo(media);
  if (!info) return null;
  return { state: info.state, mime: info.mime, url: info.state === MediaState.stored ? url : null };
}

type MessageRow = Awaited<ReturnType<Tx['message']['findMany']>>[number];

export interface ControlEvent {
  at: Date;
  to: ConversationControl;
  reason: string | null;
}

function messageView(m: MessageRow, conversationId: string): MessageView {
  return {
    id: m.id,
    author: AUTHOR_BY_COLUMN[m.author],
    type: m.type,
    text: m.text,
    media: mediaView(m.media, mediaUrl(conversationId, m.id)),
    at: m.createdAt,
    imported: m.imported,
    sentFromPhone: m.sentFromPhone,
    redacted: m.redactedAt !== null,
    deleted: m.deletedAt !== null,
    edited: m.edited,
  };
}

export async function readConversation(tx: Tx, conversationId: string) {
  const row = await tx.conversation.findUnique({
    where: { id: conversationId },
    include: { contact: true },
  });
  if (!row) return null;
  const messages = await tx.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'desc' },
    take: DETAIL_MESSAGES,
  });
  const audit = await tx.auditLog.findMany({
    where: { entity: AUDIT_ENTITY, entityId: conversationId, action: { in: SHOWN_AUDIT } },
    orderBy: { createdAt: 'asc' },
  });
  const draft = await findPendingDraft(tx, conversationId);
  const last = messages[0];
  const lastAuthor = last ? AUTHOR_BY_COLUMN[last.author] : null;
  const state = stateOf({ control: row.control, hasDraft: draft !== null, lastAuthor });
  return {
    id: row.id,
    contactId: row.contactId,
    name: row.contact.name,
    phone: row.contact.phoneE164,
    personal: row.contact.personal,
    control: row.control,
    state,
    handoffReason: handoffReasonOf({ ...row, needsYou: state === InboxState.needsYou }),
    unreadCount: row.unreadCount,
    /** JOR-02 (H-126): where the patient is; shown to the professional, never to the model. */
    journeyStage: row.journeyStage,
    draft: draft && draftView(draft),
    messages: messages.toReversed().map((m) => messageView(m, conversationId)),
    events: audit.map((entry) => controlEvent(entry.createdAt, entry.after)),
  };
}

/** H-84: the panel reads what the approval will do, never the raw proposal. */
function draftView({ turnId, text, version, proposal, handoff }: PendingDraft) {
  const parsed = proposalSchema.safeParse(proposal);
  const action = draftActionLabel(parsed.success ? parsed.data : null, handoff);
  return { turnId, text, version, action };
}

const controlAfter = z.object({
  control: z.enum(ConversationControl),
  reason: z.string().nullish(),
});

function controlEvent(at: Date, after: unknown): ControlEvent {
  const { control, reason } = controlAfter.parse(after);
  return { at, to: control, reason: reason ?? null };
}
