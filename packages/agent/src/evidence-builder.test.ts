import {
  ActionKind,
  checkReply,
  EvidenceKind,
  EvidenceSource,
  Violation,
  type Evidence,
  type ToolFacts,
} from '@app/ai';
import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { buildLedger, replyRules } from './evidence-builder.ts';
import type { AgentInput } from './input.ts';

// FID-04 (H-143): the per-turn ledger, and the rules the validation reads from it.

const NOW = new Date('2027-01-04T12:00:00Z');
const NO_FACTS: ToolFacts = { cents: [], times: [], actions: [], links: [] };

const input = (patient: string): AgentInput =>
  ({
    tenantId: 't1',
    autonomy: 'auto',
    plan: 'essential',
    timezone: 'America/Sao_Paulo',
    profile: {
      professionalName: 'Dra. Ana Exemplo',
      services: [{ id: 's1', name: 'Avaliação', minutes: 60, priceCents: 18_000 }],
      knowledge: [],
      hours: ['segunda a sexta, 9h às 18h'],
      pricesForbidden: false,
      sensitivity: Sensitivity.health,
    },
    state: {
      now: 'segunda-feira, 04/01/2027, 09:06',
      appointments: ['quarta, 06/01, às 11h: Avaliação'],
      done: [],
      contactName: 'Maria',
    },
    history: [
      { role: 'user', content: patient },
      { role: 'assistant', content: 'Tenho quinta, 07/01, às 15h.' },
    ],
    urgencyTerms: [],
    forbiddenTerms: [],
    personalNames: [],
  }) as unknown as AgentInput;

const asKnowledge = (answer: string) => ({ question: 'Preço', answer });

interface Extras {
  facts?: ToolFacts;
  extra?: Evidence[];
  knowledge?: string[];
}

const build = (patient: string, { facts = NO_FACTS, extra = [], knowledge = [] }: Extras = {}) => {
  const base = input(patient);
  const given = { ...base, profile: { ...base.profile, knowledge: knowledge.map(asKnowledge) } };
  const ledger = buildLedger(given, { facts, conversationId: 'c1', now: NOW });
  return replyRules(given, { ...ledger, ledger: [...ledger.ledger, ...extra] });
};

describe('buildLedger', () => {
  it('labels each fact with its source and the conversation scope', () => {
    const { ledger } = buildLedger(input('oi'), {
      facts: NO_FACTS,
      conversationId: 'c1',
      now: NOW,
    });
    const of = (kind: string) => ledger.filter((one) => one.kind === kind);
    expect(of(EvidenceKind.price).map((one) => [one.source, one.value])).toEqual([
      [EvidenceSource.catalog, '18000'],
    ]);
    expect(of(EvidenceKind.appointment).map((one) => one.value)).toEqual(['11:00']);
    expect(of(EvidenceKind.appointment)[0]?.scope).toEqual({ conversationId: 'c1' });
    expect(of(EvidenceKind.price)[0]?.scope).toEqual({});
    expect(new Set(ledger.map((one) => one.id)).size).toBe(ledger.length);
  });
});

describe('replyRules from the ledger', () => {
  it('reads the same facts as before: catalog, offers, agenda, clock', () => {
    const rules = build('pode ser às 14h?');
    expect(rules.catalogCents).toEqual([18_000]);
    expect(rules.offeredTimes).toEqual(['15:00', '11:00']);
    expect(rules.bookedTimes).toEqual(['11:00']);
    expect(rules.patientTimes).toEqual(['14:00']);
    expect(rules.knownSlots).toEqual(['06/01 11:00', '07/01 15:00']);
    expect(rules.knownNames).toContain('Maria');
  });

  it('"o Pix caiu" from the patient does not back "recebemos seu Pix"', () => {
    const said: Evidence = {
      id: 'p',
      kind: EvidenceKind.payment,
      source: EvidenceSource.patient,
      scope: { conversationId: 'c1' },
      value: ActionKind.paid,
      observedAt: NOW,
    };
    const rules = build('Acho que o Pix caiu', { extra: [said] });
    expect(rules.facts.actions).toEqual([]);
    expect(checkReply('Recebemos seu Pix!', rules).blocking).toEqual([
      Violation.unconfirmedPayment,
    ]);
  });

  it('evidence of another conversation or appointment is unsupported', () => {
    const other: Evidence = {
      id: 'o',
      kind: EvidenceKind.appointment,
      source: EvidenceSource.state,
      scope: { conversationId: 'c1', appointmentId: 'not-this-contact' },
      value: '16:00',
      observedAt: NOW,
    };
    const rules = build('oi', { extra: [other, { ...other, scope: { conversationId: 'c9' } }] });
    expect(rules.bookedTimes).toEqual(['11:00']);
    expect(checkReply('Está marcada para sexta às 16h.', rules).blocking).toContain(
      Violation.unconfirmedAction,
    );
  });

  it('an expired price is unsupported', () => {
    const stale: Evidence = {
      id: 's',
      kind: EvidenceKind.price,
      source: EvidenceSource.catalog,
      scope: {},
      value: '15000',
      observedAt: NOW,
      validUntil: new Date('2027-01-01T00:00:00Z'),
    };
    const rules = build('quanto custa?', { extra: [stale] });
    expect(checkReply('Fica R$ 150,00.', rules).blocking).toEqual([Violation.unknownPrice]);
    expect(checkReply('Fica R$ 180,00.', rules).blocking).toEqual([]);
  });

  it('logs counts only: the tally never carries the reply text', () => {
    const report = checkReply('Fica R$ 150,00 às 14h, Maria.', build('oi'));
    const line = JSON.stringify(report.tally);
    expect(line).not.toMatch(/150|14|Maria/);
    expect(report.tally).toEqual({ 'price.unsupported': 1, 'time.unsupported': 1 });
  });
});

// H-191: a line break in the patient's text stayed a literal "\n" glued to the next word.
describe('patient text in the rules', () => {
  it('keeps line breaks as line breaks, with no JSON quoting', () => {
    const rules = build('quero marcar\npara minha mãe\nAna');
    expect(rules.patientText).toBe('quero marcar\npara minha mãe\nAna');
  });
});

// H-198: a service's own price is unconditional, even when a knowledge sentence repeats it with a condition.
describe('conditional price rules', () => {
  it('lets a service price through when a conditional sentence has the same amount', () => {
    const knowledge = ['Quem vem pelo site paga R$ 180'];
    const rules = build('quanto custa a avaliação?', { knowledge });
    expect(checkReply('A avaliação custa R$ 180,00.', rules).blocking).toEqual([]);
  });
});
