import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { Identity, type AgentProfile } from '../src/agent/prompt.ts';
import { profileFacts } from './golden-facts.ts';
import {
  DraftAuthor,
  GoldenSource,
  mergeGolden,
  toCandidate,
  toRatedCase,
  type DraftRow,
} from './golden.ts';
import { FailureKind, Verdict } from './taxonomy.ts';
import { Speaker } from './transcript.ts';

// Fictitious data only.
const row: DraftRow = {
  turnId: 't-1',
  discarded: false,
  draft: 'Oi Marta! A avaliação custa R$ 180 e tenho às 15h.',
  sent: { text: 'Oi Marta! A avaliação custa R$ 180 e tenho às 15h.', author: DraftAuthor.ai },
  history: [
    { author: DraftAuthor.patient, text: 'oi sou a Marta Lima, meu cel 11 98765-4321' },
    { author: DraftAuthor.system, text: 'interno' },
  ],
  names: ['Marta Lima'],
  facts: 'Avaliação: R$ 180, 60 min.',
};

describe('golden candidates', () => {
  it('a rated answer comes labeled with the professional reason (H-79)', () => {
    const item = toRatedCase({
      messageId: 'm-1',
      reason: FailureKind.inventedFact,
      reply: 'Marta, aceitamos só dinheiro.',
      history: row.history,
      names: row.names,
      facts: row.facts,
    });
    expect(item).toMatchObject({
      source: GoldenSource.rated,
      reply: '[nome], aceitamos só dinheiro.',
      label: { verdict: Verdict.fail, kinds: [FailureKind.inventedFact] },
    });
  });

  it('masks names and phones but keeps prices and times', () => {
    const item = toCandidate(row);
    expect(item.reply).toBe('Oi [nome]! A avaliação custa R$ 180 e tenho às 15h.');
    expect(item.lines).toEqual([
      { speaker: Speaker.patient, text: 'oi sou a [nome], meu cel [telefone]' },
    ]);
    expect(item.facts).toContain('R$ 180');
    expect(item.label).toBeNull();
  });

  it('suggests pass for an approved draft and fail for edited or discarded ones', () => {
    expect(toCandidate(row)).toMatchObject({
      source: GoldenSource.approved,
      suggested: Verdict.pass,
    });
    const edited = toCandidate({
      ...row,
      sent: { text: 'Oi Marta, custa R$ 180.', author: DraftAuthor.human },
    });
    expect(edited).toMatchObject({
      source: GoldenSource.edited,
      suggested: Verdict.fail,
      ownerVersion: 'Oi [nome], custa R$ 180.',
    });
    const discarded = toCandidate({ ...row, discarded: true, sent: null });
    expect(discarded.source).toBe(GoldenSource.discarded);
    expect(discarded.ownerVersion).toBeUndefined();
  });

  it('merges new candidates without touching labeled ones', () => {
    const labeled = {
      ...toCandidate(row),
      label: { verdict: Verdict.pass, kinds: [], note: 'ok' },
    };
    const merged = mergeGolden(
      [labeled],
      [toCandidate(row), toCandidate({ ...row, turnId: 't-2' })],
    );
    expect(merged.map((item) => item.id)).toEqual(['t-1', 't-2']);
    expect(merged[0]?.label?.note).toBe('ok');
  });
});

describe('golden facts', () => {
  const profile: AgentProfile = {
    identity: Identity.assistant,
    assistantName: 'Lia',
    professionalName: 'Dra. Fictícia',
    specialty: 'quiropraxia',
    sensitivity: Sensitivity.health,
    vocabulary: 'paciente',
    tone: undefined,
    examples: ['Oi! Aqui é a Dra. Fictícia'],
    services: [{ id: 's', name: 'Avaliação', minutes: 60, priceCents: 18000 }],
    pricesForbidden: false,
    hours: ['segunda: 8h às 18h'],
    cancellationRule: undefined,
    address: 'Rua Exemplo, 100',
    arrival: undefined,
    knowledge: [{ question: 'Estacionamento?', answer: 'Na rua.' }],
  };

  it('lists business facts without names or tone examples', () => {
    const facts = profileFacts(profile);
    expect(facts).toContain('- Avaliação: 60 min, R$ 180,00');
    expect(facts).toContain('Horários: segunda: 8h às 18h');
    expect(facts).toContain('- Estacionamento?: Na rua.');
    expect(facts).not.toContain('Fictícia');
    expect(profileFacts({ ...profile, pricesForbidden: true })).not.toContain('R$');
  });
});
