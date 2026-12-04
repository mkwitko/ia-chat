import { CloudApiError, QrSendRefusal, QrSendRefused, WahaError } from '@app/channels';
import { describe, expect, it } from 'vitest';
import { SendFailureReason as Reason, sendFailureReason } from './send-failure.ts';

const BAD_REQUEST = 400;
const SERVER_ERROR = 500;

describe('sendFailureReason', () => {
  it.each([
    ['131030', Reason.recipientNotAllowed],
    ['131047', Reason.outsideWindow],
    ['131026', Reason.undeliverable],
    ['130429', Reason.rateLimited],
    ['190', Reason.authExpired],
    ['999999', Reason.unknown],
  ])('Cloud API %s', (code, reason) => {
    expect(sendFailureReason(new CloudApiError(BAD_REQUEST, code, 'x'))).toBe(reason);
  });

  it('maps WAHA and QR refusals, and falls back to unknown', () => {
    expect(sendFailureReason(new WahaError(SERVER_ERROR, 'x'))).toBe(Reason.disconnected);
    expect(sendFailureReason(new WahaError(0, 'x'))).toBe(Reason.unknown);
    expect(sendFailureReason(new QrSendRefused(QrSendRefusal.dayCap))).toBe(Reason.rateLimited);
    expect(sendFailureReason(new Error('boom'))).toBe(Reason.unknown);
  });
});
