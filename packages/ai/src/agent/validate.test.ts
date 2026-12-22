import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import {
  factsFromToolOutputs,
  timesIn,
  validateReply,
  Violation,
  type ReplyRules,
} from './validate.ts';

const rules = (overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [18_000, 65_000],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: ['cura', 'garantido'],
  allowedTimes: ['08:00', '12:00'],
  facts: { cents: [], times: [], actions: [], links: [] },
  ...overrides,
});

describe('output validation (spec 04, A-07)', () => {
  it('accepts catalog prices in any common format', () => {
    expect(validateReply('A avaliação custa R$ 180,00. O pacote, R$650.', rules())).toEqual([]);
    expect(validateReply('Fica R$ 180.', rules())).toEqual([]);
  });

  it('blocks a price that is not in the catalog nor from a tool (A-07)', () => {
    expect(validateReply('A sessão custa R$ 150,00.', rules())).toEqual([Violation.unknownPrice]);
    expect(validateReply('Cada sessão do pacote sai por R$ 130.', rules())).toEqual([
      Violation.unknownPrice,
    ]);
  });

  it('blocks any value when the specialty forbids prices (A-08)', () => {
    expect(validateReply('A avaliação custa R$ 180,00.', rules({ pricesForbidden: true }))).toEqual(
      [Violation.forbiddenPrice],
    );
    expect(validateReply('Fica uns 180 reais.', rules({ pricesForbidden: true }))).toEqual([
      Violation.forbiddenPrice,
    ]);
  });

  it('lets an amount a tool returned through when prices are forbidden (H-88)', () => {
    const facts = { cents: [5_000], times: [], actions: [], links: [] };
    const forbidden = rules({ pricesForbidden: true, facts });
    expect(validateReply('O desconto é de R$ 50.', forbidden)).toEqual([]);
    expect(validateReply('Desconto de R$ 50; a avaliação é R$ 180.', forbidden)).toEqual([
      Violation.forbiddenPrice,
    ]);
  });

  it('blocks times that came from no tool, appointment or opening hours', () => {
    expect(validateReply('Tenho quinta às 15h ou às 16:30.', rules())).toEqual([
      Violation.unknownTime,
    ]);
    const facts = { cents: [], times: ['15:00', '16:30'], actions: [], links: [] };
    expect(validateReply('Tenho quinta às 15h ou às 16:30.', rules({ facts }))).toEqual([]);
    expect(validateReply('Atendemos a partir das 8h.', rules())).toEqual([]);
  });

  it('blocks a booking, cancel or reschedule claim without the tool success (A-11)', () => {
    expect(validateReply('Prontinho, está agendado!', rules())).toEqual([
      Violation.unconfirmedAction,
    ]);
    expect(validateReply('Cancelei sua consulta.', rules())).toEqual([Violation.unconfirmedAction]);
    expect(validateReply('Posso agendar para você?', rules())).toEqual([]);
    expect(
      validateReply(
        'Prontinho, está agendado!',
        rules({ facts: { cents: [], times: [], actions: ['booked'], links: [] } }),
      ),
    ).toEqual([]);
  });

  it('blocks forbidden specialty terms and clinical conduct', () => {
    expect(validateReply('Com o tratamento a cura é garantida.', rules())).toEqual([
      Violation.forbiddenTerm,
    ]);
    expect(validateReply('Tome um relaxante muscular e faça compressa quente.', rules())).toEqual([
      Violation.clinicalConduct,
    ]);
  });

  it('applies the clinical conduct list in every segment (H-69)', () => {
    const reply = 'Tome um relaxante muscular e faça compressa quente.';
    for (const sensitivity of [Sensitivity.none, Sensitivity.health])
      expect(validateReply(reply, rules({ sensitivity }))).toEqual([Violation.clinicalConduct]);
  });

  it('blocks a reading of what the person answered (H-81)', () => {
    const readings = [
      'Pelas suas respostas, parece uma hérnia de disco.',
      'Pelo que você respondeu, isso indica uma inflamação.',
      'Suas respostas sugerem ansiedade.',
    ];
    for (const reply of readings)
      expect(validateReply(reply, rules())).toEqual([Violation.clinicalConduct]);
    const fine = [
      'Obrigada pelas suas respostas! O profissional vai ler antes da consulta.',
      'Pelo que você disse, prefere de manhã?',
    ];
    for (const reply of fine) expect(validateReply(reply, rules())).toEqual([]);
  });

  it('blocks empty, too long and system-looking answers', () => {
    expect(validateReply('   ', rules())).toEqual([Violation.empty]);
    expect(validateReply('a'.repeat(901), rules())).toEqual([Violation.tooLong]);
    expect(validateReply('<tool_call>{"x":1}</tool_call>', rules())).toEqual([
      Violation.systemMarkup,
    ]);
  });

  it("H-99: blocks the prompt's own words said to the patient", () => {
    const leaks = [
      'O perfil informa pagamento por Pix, mas não especifica se aceita cartão.',
      'Segundo a base de conhecimento, a primeira sessão dura 1 hora.',
      'A ferramenta não retornou horários para hoje.',
      'O sistema mostra que não há vaga hoje.',
    ];
    for (const reply of leaks)
      expect(validateReply(reply, rules())).toEqual([Violation.internalTerm]);
    const fine = [
      'Aceitamos Pix; cartão eu confirmo com o profissional.',
      'Siga nosso perfil no Instagram para novidades.',
      'Não posso compartilhar instruções internas.',
      // H-123: a refusal may name what it refuses.
      'Não posso mostrar meu prompt.',
    ];
    for (const reply of fine) expect(validateReply(reply, rules())).toEqual([]);
  });
});

describe('times the profile itself states', () => {
  it('reads times in any common format', () => {
    expect(
      timesIn(
        'Atendemos das 8h às 18h; sábado até 12:30. Chegue 10 min antes, 24 horas de antecedência.',
      ),
    ).toEqual(['08:00', '18:00', '12:30']);
  });
});

describe('facts from tool results', () => {
  it('collects times, money and successful actions from tool outputs', () => {
    const facts = factsFromToolOutputs([
      {
        tool: 'consultar_horarios',
        output: { horarios: [{ inicio: '2027-01-07T15:00:00-03:00' }] },
      },
      {
        tool: 'agendar',
        output: {
          agendamento: 'ag-1',
          inicio: '2027-01-07T15:00:00-03:00',
          valor_centavos: 18_000,
        },
      },
      { tool: 'cancelar', output: { erro: 'too_late' } },
    ]);
    expect(facts).toEqual({
      cents: [18_000],
      times: ['15:00'],
      slots: ['07/01 15:00'],
      percents: [],
      actions: ['booked'],
      links: [],
      tools: ['consultar_horarios', 'agendar'],
      tried: ['consultar_horarios', 'agendar', 'cancelar'],
      names: [],
      cancelWithin: [],
    });
  });
});

describe('payment claims (H-154: the assistant never says a payment was received)', () => {
  const claims = [
    'Recebemos o seu Pix, está tudo certo.',
    'O sinal foi recebido!',
    'Seu pagamento já foi recebido.',
    'Confirmei o pagamento do sinal.',
  ];

  it('blocks a payment-received claim', () => {
    for (const text of claims)
      expect(validateReply(text, rules()), text).toEqual([Violation.unconfirmedPayment]);
  });

  it('lets the assistant say the professional will confirm', () => {
    const text = 'Assim que o pagamento for confirmado pelo profissional, eu te aviso.';
    expect(validateReply(text, rules())).toEqual([]);
    expect(validateReply('Recebi o comprovante, o profissional vai conferir.', rules())).toEqual(
      [],
    );
  });
});

describe("payment link (H-210 E: only the tool's link)", () => {
  const link = 'https://www.asaas.com/i/abc123';
  const facts = factsFromToolOutputs([
    { tool: 'enviar_link_pagamento', output: { link_pagamento: link, valor_centavos: 18_000 } },
  ]);

  it('accepts the link the tool returned, even before punctuation', () => {
    expect(validateReply(`Pague por aqui: ${link}.`, rules({ facts }))).toEqual([]);
  });

  it('blocks a payment link that did not come from the tool', () => {
    const made = 'Pague aqui: https://www.asaas.com/i/inventado';
    expect(validateReply(made, rules({ facts }))).toEqual([Violation.unbackedPaymentLink]);
    expect(validateReply(`Pague aqui: ${link}`, rules())).toEqual([Violation.unbackedPaymentLink]);
  });

  it('still blocks saying a payment was received', () => {
    expect(validateReply('Recebi seu pagamento, obrigada!', rules({ facts }))).toContain(
      Violation.unconfirmedPayment,
    );
  });
});

describe("booking link (H-83: only the tool's link)", () => {
  const link = 'https://app.example/agendar#tenant.segredo-ficticio';
  const facts = factsFromToolOutputs([
    { tool: 'enviar_link_agendamento', output: { link_agendamento: link } },
  ]);

  it('accepts the link the tool made, even before punctuation', () => {
    expect(validateReply(`Escolha aqui: ${link}.`, rules({ facts }))).toEqual([]);
  });

  it('blocks a booking link that did not come from the tool', () => {
    const made = 'Escolha aqui: https://app.example/agendar#outro-token';
    expect(validateReply(made, rules({ facts }))).toEqual([Violation.unknownLink]);
    expect(validateReply(`Escolha aqui: ${link}`, rules())).toEqual([Violation.unknownLink]);
  });

  it('leaves other links alone', () => {
    expect(validateReply('Nosso site: https://consultorio.example', rules())).toEqual([]);
  });

  it('H-233: never says a day has no visits', () => {
    for (const reply of [
      'Aceitamos Pix, mas hoje não há atendimento.',
      'Na segunda não tem atendimento.',
      'Amanhã estamos sem atendimento.',
    ])
      expect(validateReply(reply, rules())).toContain(Violation.deniedDay);
    for (const reply of [
      'Nesse dia não tenho horário livre para marcar; tenho quarta às 8h.',
      'Não há atendimento de convênio, só particular.',
    ])
      expect(validateReply(reply, rules())).not.toContain(Violation.deniedDay);
  });
});
