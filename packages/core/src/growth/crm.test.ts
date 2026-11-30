import { describe, expect, it } from 'vitest';
import { normalizeTags, sameTag } from './crm.ts';

describe('crm tags (H-58)', () => {
  it('trims, collapses spaces and drops empties', () => {
    expect(normalizeTags(['  retorno   mensal ', '', '   '])).toEqual(['retorno mensal']);
  });

  it('keeps the first spelling of a tag typed twice with different case', () => {
    expect(normalizeTags(['VIP', 'vip ', 'Vip', 'convênio'])).toEqual(['VIP', 'convênio']);
  });

  it('compares tags without case', () => {
    expect(sameTag('VIP', 'vip')).toBe(true);
    expect(sameTag('vip', 'vips')).toBe(false);
  });
});
