import { describe, expect, it } from 'vitest';
import { depositExpiredParams } from './expired-template.ts';

describe('depositExpiredParams', () => {
  it('gives dd/MM and HH:mm in the tenant timezone', () => {
    const startsAt = new Date('2027-01-04T12:00:00Z');
    expect(depositExpiredParams({ startsAt, timezone: 'America/Sao_Paulo' })).toEqual([
      '04/01',
      '09:00',
    ]);
  });
});
