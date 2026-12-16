import { FailureKind } from '@app/db';
import { describe, expect, it } from 'vitest';
import type { DayDigest } from './daily-digest.ts';
import { dailyReviewEmail, hasActivity } from './daily-text.ts';

const QUIET: DayDigest = {
  tenantId: 'tenant-1',
  tenantName: 'Clínica Fictícia',
  day: '2027-01-10',
  graded: 0,
  failed: 0,
  kinds: {},
  unanswered: 0,
  validationBlocks: 0,
  costMicroUsd: 0n,
};
const BUSY: DayDigest = {
  ...QUIET,
  graded: 5,
  failed: 2,
  kinds: { [FailureKind.too_long]: 2 },
  unanswered: 1,
  validationBlocks: 3,
  costMicroUsd: 12_500n,
};

describe('daily review e-mail', () => {
  it('lists counts, cost and the operator link per tenant', () => {
    const { text, to } = dailyReviewEmail({
      to: 'op@example.com',
      digests: [BUSY],
      panelUrl: 'https://app.test',
    });
    expect(to).toBe('op@example.com');
    expect(text).toContain('Clínica Fictícia (2027-01-10)');
    expect(text).toContain('Avaliadas: 5, reprovadas: 2');
    expect(text).toContain('Tipos de falha: 1 (too_long 2)');
    expect(text).toContain('Conversas sem resposta: 1');
    expect(text).toContain('Bloqueios de validação: 3');
    expect(text).toContain('US$ 0.0125');
    expect(text).toContain('https://app.test/operador?cliente=tenant-1');
  });

  it('has activity only when something was graded, unanswered, blocked or paid', () => {
    expect(hasActivity([QUIET])).toBe(false);
    expect(hasActivity([QUIET, BUSY])).toBe(true);
    expect(hasActivity([{ ...QUIET, costMicroUsd: 1n }])).toBe(true);
  });
});
