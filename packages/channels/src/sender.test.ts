import { ChannelKind, ChannelStatus, type Tx } from '@app/db';
import { describe, expect, it } from 'vitest';
import { createChannelSender } from './sender.ts';

// The owner disconnected the number: neither the worker nor the panel may send through it, even
// with our own fallback token configured.

const tx = (status: ChannelStatus) =>
  ({
    conversation: {
      findUniqueOrThrow: () =>
        Promise.resolve({
          contact: { id: 'c', phoneE164: '+5511900000000' },
          channel: { id: 'ch', kind: ChannelKind.cloud_api, status, phoneNumberId: '1' },
        }),
    },
  }) as unknown as Tx;

const config = { accessToken: 'our-token', devFallback: true, log: () => undefined };

describe('channel sender', () => {
  it('refuses a removed channel', async () => {
    const send = createChannelSender(config);
    await expect(
      send(tx(ChannelStatus.removed), { conversationId: 'x', text: 'oi' }),
    ).rejects.toThrow(/disconnected/);
  });

  it('still sends through a connected one', async () => {
    const send = createChannelSender(config);
    const result = await send(tx(ChannelStatus.connected), {
      conversationId: 'x',
      text: 'oi',
    }).catch((error: unknown) => error);
    expect(String(result)).not.toMatch(/disconnected/);
  });
});
