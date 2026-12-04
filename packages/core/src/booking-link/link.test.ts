import { describe, expect, it } from 'vitest';
import { readLinkToken } from '../anamnesis/link.ts';
import { bookingSecret, bookingUrl } from './link.ts';

const TENANT = '0190a8a0-0000-7000-8000-000000000001';
const LINK = '0190a8a0-0000-7000-8000-000000000002';
const KEY = 'a-fictitious-key-for-tests';

describe('booking link secret (H-83)', () => {
  it('derives the same secret from the same id and key, so a live link can be sent again', () => {
    expect(bookingSecret(LINK, KEY)).toBe(bookingSecret(LINK, KEY));
    expect(bookingSecret(LINK, KEY)).not.toBe(bookingSecret(LINK, `${KEY}x`));
  });

  it('is random without a key', () => {
    expect(bookingSecret(LINK, undefined)).not.toBe(bookingSecret(LINK, undefined));
  });

  it('makes a token the shared reader accepts, carried in the fragment', () => {
    const secret = bookingSecret(LINK, KEY);
    const token = `${TENANT}.${secret}`;
    expect(readLinkToken(token)).toEqual({ tenantId: TENANT, secret });
    expect(bookingUrl('https://app.example', token)).toBe(`https://app.example/agendar#${token}`);
  });
});
