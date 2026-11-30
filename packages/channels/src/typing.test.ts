import { ChannelKind } from '@app/db';
import { describe, expect, it } from 'vitest';
import { scriptedFetch } from './channel-contract.ts';
import { SESSION, WAHA_BASE_URL } from './fixtures/waha-webhooks.ts';
import { typingFor, type TypingChannel } from './typing.ts';

const json = () => new Response('{}');
const base: TypingChannel = {
  kind: ChannelKind.cloud_api,
  phoneNumberId: '111',
  accessTokenEnc: null,
  gatewaySession: null,
};

describe('typingFor', () => {
  it('uses the Cloud API read receipt with typing for an official channel', async () => {
    const http = scriptedFetch([json()]);
    await typingFor(base, { accessToken: 'token', fetch: http.fetch })?.markReadAndTyping(
      'wamid.IN',
    );
    expect(http.urls).toHaveLength(1);
    expect(http.urls[0]).toContain('/111/messages');
  });

  it('uses seen and startTyping for a QR code channel', async () => {
    const http = scriptedFetch([json(), json()]);
    const waha = { baseUrl: WAHA_BASE_URL, apiKey: 'chave', fetch: http.fetch };
    const channel = { ...base, kind: ChannelKind.qr_gateway, gatewaySession: SESSION };
    await typingFor(channel, { accessToken: undefined, waha })?.markReadAndTyping(
      'false_5541999990001@c.us_3EB0IN1',
    );
    expect(http.urls).toEqual([
      `${WAHA_BASE_URL}/api/sendSeen`,
      `${WAHA_BASE_URL}/api/startTyping`,
    ]);
  });

  it('does nothing when the channel has no way to send', () => {
    expect(typingFor(base, { accessToken: undefined })).toBeNull();
    expect(typingFor({ ...base, kind: ChannelKind.qr_gateway }, { accessToken: 'x' })).toBeNull();
  });
});
