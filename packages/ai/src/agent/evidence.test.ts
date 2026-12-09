import { describe, expect, it } from 'vitest';
import {
  AUTHORITY,
  EvidenceKind,
  EvidenceSource,
  usable,
  usableValues,
  type Evidence,
} from './evidence.ts';

// H-143: authority by kind, scope and validity decide what a reply may lean on.

const NOW = new Date('2027-01-04T12:00:00Z');
const CTX = { conversationId: 'conv-1', appointmentIds: ['appt-1'], now: NOW };

const evidence = (over: Partial<Evidence>): Evidence => ({
  id: 'e1',
  kind: EvidenceKind.payment,
  source: EvidenceSource.tool,
  scope: { conversationId: 'conv-1' },
  value: 'paid',
  observedAt: NOW,
  ...over,
});

describe('usable (H-143)', () => {
  it('accepts a paid deposit the tool read for this conversation', () => {
    expect(usable(evidence({}), CTX)).toBe(true);
  });

  it('never lets what the patient said back a clinic fact ("o Pix caiu")', () => {
    for (const kind of [EvidenceKind.payment, EvidenceKind.price, EvidenceKind.action])
      expect(usable(evidence({ kind, source: EvidenceSource.patient }), CTX)).toBe(false);
  });

  it('treats evidence of another conversation or another appointment as unsupported', () => {
    expect(usable(evidence({ scope: { conversationId: 'conv-2' } }), CTX)).toBe(false);
    const other = { conversationId: 'conv-1', appointmentId: 'appt-9' };
    expect(usable(evidence({ scope: other }), CTX)).toBe(false);
    const own = { conversationId: 'conv-1', appointmentId: 'appt-1' };
    expect(usable(evidence({ scope: own }), CTX)).toBe(true);
  });

  it('drops a price past its validUntil', () => {
    const price = { kind: EvidenceKind.price, source: EvidenceSource.catalog, value: '18000' };
    expect(usable(evidence({ ...price, validUntil: new Date('2027-01-03T00:00:00Z') }), CTX)).toBe(
      false,
    );
    expect(usable(evidence({ ...price, validUntil: new Date('2027-01-05T00:00:00Z') }), CTX)).toBe(
      true,
    );
  });

  it('has no source for clinical facts', () => {
    expect(AUTHORITY[EvidenceKind.clinical]).toEqual([]);
  });

  it('filters values by kind and source', () => {
    const ledger = [
      evidence({ id: 'a', kind: EvidenceKind.price, source: EvidenceSource.catalog, value: '1' }),
      evidence({ id: 'b', kind: EvidenceKind.price, source: EvidenceSource.tool, value: '2' }),
      evidence({ id: 'c', kind: EvidenceKind.price, source: EvidenceSource.patient, value: '3' }),
    ];
    expect(usableValues({ ledger, ctx: CTX }, EvidenceKind.price)).toEqual(['1', '2']);
    expect(usableValues({ ledger, ctx: CTX }, EvidenceKind.price, [EvidenceSource.tool])).toEqual([
      '2',
    ]);
  });
});
