// Channel abstraction (spec 03, "Abstração de canal"). The domain never imports Meta types.

export const InboundKind = {
  message: 'message',
  ownerEcho: 'owner_echo',
  status: 'status',
  /** H-258: an emoji on one of our messages; an empty one (taken back) is never sent on. */
  reaction: 'reaction',
  /** H-271: the author deleted a message on WhatsApp. */
  deleted: 'deleted',
  channelState: 'channel_state',
  /** Coexistence history sync (E-24b): a past message, imported as read-only context. */
  historyMessage: 'history_message',
  historyProgress: 'history_progress',
  /** The owner refused to share the history in the Business app (Meta error 2593109). */
  historyDeclined: 'history_declined',
  /** Coexistence phone-book sync (`smb_app_state_sync`). */
  contactSync: 'contact_sync',
} as const;

export const ContactAction = { add: 'add', remove: 'remove' } as const;
export type ContactAction = (typeof ContactAction)[keyof typeof ContactAction];

export const ContentType = {
  text: 'text',
  audio: 'audio',
  image: 'image',
  document: 'document',
  sticker: 'sticker',
  location: 'location',
  interactiveReply: 'interactive_reply',
  unsupported: 'unsupported',
} as const;

export const DeliveryStatus = {
  sent: 'sent',
  delivered: 'delivered',
  read: 'read',
  failed: 'failed',
} as const;
export type DeliveryStatus = (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

export const ChannelState = {
  connected: 'connected',
  disconnected: 'disconnected',
  restricted: 'restricted',
} as const;
export type ChannelState = (typeof ChannelState)[keyof typeof ChannelState];

/** RF-23b: the patient is known by BSUID first; the phone may be missing. */
export interface ContactRef {
  bsuid?: string | undefined;
  phoneE164?: string | undefined;
  name?: string | undefined;
}

export type MediaType =
  | typeof ContentType.audio
  | typeof ContentType.image
  | typeof ContentType.document
  | typeof ContentType.sticker;

export type MessageContent =
  /** `edited`: the new text of a message sent before (H-271). */
  | { type: typeof ContentType.text; text: string; edited?: true }
  | { type: MediaType; mediaId: string; mime: string; caption?: string | undefined }
  | { type: typeof ContentType.location; lat: number; lng: number }
  | { type: typeof ContentType.interactiveReply; id: string; title: string }
  | { type: typeof ContentType.unsupported; raw: string };

export interface ProviderError {
  code: string;
  title?: string | undefined;
}

export type InboundEvent =
  | {
      kind: typeof InboundKind.message;
      providerMessageId: string;
      /** H-271: the message it answers ("responder" on WhatsApp). */
      quotedId?: string | undefined;
      contact: ContactRef;
      at: Date;
      content: MessageContent;
    }
  | {
      kind: typeof InboundKind.ownerEcho;
      providerMessageId: string;
      quotedId?: string | undefined;
      contact: ContactRef;
      at: Date;
      content: MessageContent;
    }
  | {
      kind: typeof InboundKind.status;
      providerMessageId: string;
      status: DeliveryStatus;
      error?: ProviderError | undefined;
      /** What Meta charged for this message, when the status carries it (H-05). */
      pricing?: MessagePricing | undefined;
      at: Date;
    }
  | {
      kind: typeof InboundKind.reaction;
      /** The message that got the emoji. */
      providerMessageId: string;
      contact: ContactRef;
      emoji: string;
      at: Date;
    }
  /** `providerMessageId`: the message that was deleted, not the notice. */
  | { kind: typeof InboundKind.deleted; providerMessageId: string; at: Date }
  | { kind: typeof InboundKind.channelState; state: ChannelState; at: Date }
  | {
      kind: typeof InboundKind.historyMessage;
      providerMessageId: string;
      contact: ContactRef;
      at: Date;
      /** Text, or `unsupported` for anything else: history media is never downloaded. */
      content: MessageContent;
      fromOwner: boolean;
    }
  | { kind: typeof InboundKind.historyProgress; progress: number; at: Date }
  | { kind: typeof InboundKind.historyDeclined; at: Date }
  | { kind: typeof InboundKind.contactSync; contact: ContactRef; action: ContactAction; at: Date };

export interface MessagePricing {
  billable: boolean;
  /** As Meta sent it: service, utility, marketing... */
  category: string;
  type?: string | undefined;
}

/** Events of one provider account (Cloud API phone_number_id), routed to one channel. */
export interface InboundBatch {
  accountId: string;
  events: InboundEvent[];
  /** This account's share of the raw body: stored per tenant, never another tenant's data. */
  raw: unknown[];
}

export interface SendResult {
  providerMessageId: string;
}

export interface TemplateRef {
  name: string;
  language: string;
  /** The approved text with {{n}} placeholders: the QR code channel sends it as plain text. */
  body?: string | undefined;
  /** Quick-reply button titles of the approved template (H-106). */
  buttons?: readonly string[] | undefined;
}

export interface ChannelAdapter {
  verifyWebhook(rawBody: Buffer, headers: Readonly<Record<string, string | undefined>>): boolean;
  parseWebhook(rawBody: Buffer): InboundBatch[];
  sendText(to: ContactRef, text: string, opts?: { replyTo?: string }): Promise<SendResult>;
  sendTemplate(to: ContactRef, template: TemplateRef, vars: readonly string[]): Promise<SendResult>;
  markReadAndTyping(providerMessageId: string): Promise<void>;
  downloadMedia(mediaId: string): Promise<{ bytes: Buffer; mime: string }>;
}
