import { ChannelKind, type Db } from '@app/db';
import { createCloudClient } from './cloud-api/client.ts';
import { tokenOf, type SenderConfig } from './sender.ts';
import { createWahaClient } from './waha/client.ts';

export interface TypingChannel {
  kind: ChannelKind;
  phoneNumberId: string | null;
  accessTokenEnc: string | null;
  gatewaySession: string | null;
}

export interface Typing {
  markReadAndTyping(providerMessageId: string): Promise<void>;
}

type TypingConfig = Pick<SenderConfig, 'accessToken' | 'readChannelToken' | 'waha'> & {
  /** Only tests pass this (fake HTTP for the Cloud API). */
  fetch?: typeof fetch | undefined;
};

/** The adapter for a channel, or null when it cannot show typing (unconfigured, dev). */
export function typingFor(channel: TypingChannel, config: TypingConfig): Typing | null {
  if (channel.kind === ChannelKind.qr_gateway) {
    if (!config.waha || !channel.gatewaySession) return null;
    return createWahaClient({ ...config.waha, session: channel.gatewaySession });
  }
  const accessToken = tokenOf(config, channel.accessTokenEnc);
  if (!accessToken || !channel.phoneNumberId) return null;
  return createCloudClient({
    phoneNumberId: channel.phoneNumberId,
    accessToken,
    fetch: config.fetch,
  });
}

export type ChannelTyping = (input: {
  tenantId: string;
  conversationId: string;
  providerMessageId: string;
}) => Promise<void>;

/** Spec 03, step 1 of a turn: "seen" and "typing" through whichever adapter the channel uses. */
export function createChannelTyping(db: Db, config: SenderConfig): ChannelTyping {
  return async ({ tenantId, conversationId, providerMessageId }) => {
    const channel = await db.withTenant(tenantId, async (tx) => {
      const found = await tx.conversation.findUniqueOrThrow({
        where: { id: conversationId },
        select: { channel: true },
      });
      return found.channel;
    });
    await typingFor(channel, config)?.markReadAndTyping(providerMessageId);
  };
}
