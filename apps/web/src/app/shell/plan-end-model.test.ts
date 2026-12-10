import { describe, expect, it } from 'vitest';
import { planEndBannerDate } from './plan-end-model';

const NOW = new Date('2027-06-01T12:00:00Z');
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

describe('planEndBannerDate', () => {
  it('shows dd/mm in the last 7 days only', () => {
    expect(planEndBannerDate(at(7), NOW)).toBe('08/06');
    expect(planEndBannerDate(at(1), NOW)).toBe('02/06');
    expect(planEndBannerDate(at(8), NOW)).toBeNull();
    expect(planEndBannerDate(at(-1), NOW)).toBeNull();
    expect(planEndBannerDate(null, NOW)).toBeNull();
  });
});
