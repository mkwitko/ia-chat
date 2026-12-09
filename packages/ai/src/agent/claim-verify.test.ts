import { describe, expect, it } from 'vitest';
import { blocks, logsOnly, tallyOf, verifyClaims } from './claim-verify.ts';
import { CATEGORY_OF, ClaimCategory, HIGH_PRECISION, found, Support } from './claims.ts';
import { EvidenceKind, EvidenceSource } from './evidence.ts';
import { ADVISORY, Violation } from './violations.ts';

// H-144: contradicted blocks; unsupported blocks only in the high-precision categories.

const NOW = new Date('2027-01-04T12:00:00Z');

describe('verifyClaims decision table (H-144)', () => {
  const rows = [
    { violation: Violation.unknownPrice, support: Support.unsupported, block: true, log: false },
    { violation: Violation.unknownPrice, support: Support.supported, block: false, log: false },
    { violation: Violation.unknownSlot, support: Support.unsupported, block: true, log: false },
    { violation: Violation.unconfirmedPayment, support: Support.contradicted, block: true },
    { violation: Violation.reservedNotConfirmed, support: Support.contradicted, block: true },
    { violation: Violation.thirdParty, support: Support.unsupported, block: true, log: false },
    { violation: Violation.unbackedRecord, support: Support.unsupported, block: false, log: true },
    { violation: Violation.thirdPerson, support: Support.unsupported, block: false, log: true },
    { violation: Violation.unsentLink, support: Support.unsupported, block: false, log: true },
    { violation: Violation.unsentLink, support: Support.contradicted, block: true, log: false },
  ];
  it.each(rows)('$violation $support → block $block', ({ violation, support, block, log }) => {
    const [claim] = verifyClaims([found(violation, '', support)]);
    expect(claim && blocks(claim)).toBe(block);
    if (log !== undefined) expect(claim && logsOnly(claim)).toBe(log);
  });
});

describe('categories', () => {
  it('logs only, never blocks, exactly the violations that are ADVISORY today', () => {
    const low = Object.entries(CATEGORY_OF)
      .filter(([, category]) => !HIGH_PRECISION.has(category))
      .map(([violation]) => violation);
    expect(new Set(low)).toEqual(ADVISORY);
  });
});

describe('evidence ids', () => {
  const ctx = { conversationId: 'c1', now: NOW };
  const price = (id: string, source: EvidenceSource, value = '18000') => ({
    id,
    kind: EvidenceKind.price,
    source,
    scope: {},
    value,
    observedAt: NOW,
  });

  it('links a supported claim to its usable evidence only', () => {
    const ledger = [
      price('cat', EvidenceSource.catalog),
      price('pat', EvidenceSource.patient),
      price('other', EvidenceSource.catalog, '15000'),
    ];
    const [claim] = verifyClaims([found(Violation.unknownPrice, '18000', Support.supported)], {
      ledger,
      ctx,
    });
    expect(claim?.evidenceIds).toEqual(['cat']);
    expect(claim?.category).toBe(ClaimCategory.price);
  });

  it('links nothing to an unsupported claim', () => {
    const ledger = [price('cat', EvidenceSource.catalog)];
    const [claim] = verifyClaims([found(Violation.unknownPrice, '18000', Support.unsupported)], {
      ledger,
      ctx,
    });
    expect(claim?.evidenceIds).toEqual([]);
  });
});

describe('tallyOf (log: counts only)', () => {
  it('counts by category and support and carries no claim value', () => {
    const claims = verifyClaims([
      found(Violation.unknownPrice, 'R$ 999 secret text', Support.unsupported),
      found(Violation.unknownPrice, '18000', Support.supported),
      found(Violation.unknownTime, '09:00', Support.supported),
    ]);
    const tally = tallyOf(claims);
    expect(tally).toEqual({ 'price.unsupported': 1, 'price.supported': 1, 'time.supported': 1 });
    expect(JSON.stringify(tally)).not.toMatch(/secret|999|09:00/);
  });
});
