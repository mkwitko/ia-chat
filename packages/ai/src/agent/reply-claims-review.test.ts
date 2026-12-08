import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { factsFromToolOutputs } from './facts.ts';
import { validateReply, Violation, type ReplyRules } from './validate.ts';

// H-121: review of H-118..H-120; good replies the new guards refused, and the bad ones they keep.

const NO_FACTS = { cents: [], times: [], actions: [], links: [] };
const rules = (overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [18_000],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['09:00'],
  facts: NO_FACTS,
  ...overrides,
});

describe('third person in the professional identity (H-121)', () => {
  const own = rules({ ownName: 'Dr. Rafael Exemplo' });

  it('lets the professional introduce himself', () => {
    for (const text of ['Oi! Aqui é o Rafael, tudo bem?', 'Aqui quem fala é o Dr. Rafael.'])
      expect(validateReply(text, own), text).toEqual([]);
  });

  it('a first name that is a common word only counts capitalised', () => {
    const rosa = rules({ ownName: 'Dra. Rosa Exemplo' });
    expect(validateReply('A sala fica perto da rosa do jardim.', rosa)).toEqual([]);
    expect(validateReply('Tenho às 9h com a Rosa.', rosa)).toEqual([Violation.thirdPerson]);
  });
});

describe('someone else’s appointment (H-121)', () => {
  it('lets service names, places and the team through', () => {
    const team = rules({ knownNames: ['Quiropraxia', 'Dra. Ana Exemplo'] });
    for (const text of [
      'A sessão de Quiropraxia custa R$ 180.',
      'A avaliação de Coluna leva uma hora.',
      'Os horários da Ana: quinta às 9h.',
    ])
      expect(validateReply(text, team), text).toEqual([]);
  });

  it('a professional named by the consult is no third party', () => {
    const facts = factsFromToolOutputs([
      {
        tool: 'consultar_horarios',
        output: { opcoes: [{ inicio: '2027-01-07T09:00:00-03:00', profissional: 'Bruno' }] },
      },
    ]);
    expect(validateReply('Os horários do Bruno: quinta às 9h.', rules({ facts }))).toEqual([]);
  });

  it('still blocks another patient by name', () => {
    expect(validateReply('O horário da Carla é sigiloso.', rules())).toEqual([
      Violation.thirdParty,
    ]);
  });
});

describe('consult offers after a refused consult (H-121)', () => {
  it('the first-visit refusal counts as a consult tried', () => {
    const facts = factsFromToolOutputs([
      { tool: 'consultar_horarios', output: { erro: 'primeira_vez', instrucao: 'pergunte' } },
    ]);
    const text = 'É a sua primeira consulta aqui? Me conta e já posso ver os horários certinhos.';
    expect(validateReply(text, rules({ facts }))).toEqual([]);
    expect(validateReply(text, rules())).toEqual([Violation.unbackedClaim]);
  });
});

describe('links that are not the booking link (H-121)', () => {
  it('lets the offer of the map or the Instagram through', () => {
    for (const text of [
      'Fica na Rua Exemplo, 100. Quer que eu te mande o link da localização?',
      'Posso te passar o link do Instagram do consultório?',
    ])
      expect(validateReply(text, rules()), text).toEqual([]);
  });

  it('still blocks the offer of the booking link', () => {
    expect(validateReply('Quer que eu te envie o link?', rules())).toEqual([Violation.unsentLink]);
  });
});

describe('presence confirmed while a deposit waits (H-121)', () => {
  it('confirmar_presenca makes "presença confirmada" true', () => {
    const facts = factsFromToolOutputs([
      {
        tool: 'listar_agendamentos_do_paciente',
        output: { agendamentos: [{ situacao_sinal: 'aguardando' }] },
      },
      { tool: 'confirmar_presenca', output: { ok: true } },
    ]);
    expect(validateReply('Sua presença está confirmada!', rules({ facts }))).toEqual([]);
  });
});
