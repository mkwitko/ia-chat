import { CloudApiError, QrSendRefusal, QrSendRefused, WahaError } from '@app/channels';
import { describe, expect, it } from 'vitest';
import { nextAttempt } from './retry.ts';

const now = new Date('2027-01-03T12:00:00Z');
const waits = (error: unknown, attempts = 1) => {
  const at = nextAttempt(error, { attempts, now });
  return at && (at.getTime() - now.getTime()) / 60_000;
};

describe('nextAttempt (H-241)', () => {
  it('waits longer each time and gives up after the fourth retry', () => {
    const down = new Error('network');
    expect([1, 2, 3, 4, 5].map((attempts) => waits(down, attempts))).toEqual([1, 5, 15, 60, null]);
  });

  it('retries what passes with time', () => {
    expect(waits(new CloudApiError(503, undefined, 'x'))).toBe(1);
    expect(waits(new CloudApiError(400, '130429', 'x'))).toBe(1);
    expect(waits(new WahaError(422, 'x'))).toBe(1);
    expect(waits(new QrSendRefused(QrSendRefusal.minuteCap))).toBe(1);
  });

  it('does not insist on a refusal', () => {
    expect(waits(new CloudApiError(400, '131026', 'x'))).toBeNull();
    expect(waits(new CloudApiError(401, '190', 'x'))).toBeNull();
    expect(waits(new CloudApiError(0, undefined, 'x'))).toBeNull();
    expect(waits(new QrSendRefused(QrSendRefusal.neverWrote))).toBeNull();
  });
});
