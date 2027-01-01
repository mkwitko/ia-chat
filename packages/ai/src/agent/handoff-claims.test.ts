import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { validateReply, Violation, type ReplyRules } from './validate.ts';

const rules = (overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['11:00', '15:00'],
  offeredTimes: ['11:00', '15:00'],
  facts: { cents: [], times: [], actions: [], links: [] },
  ...overrides,
});

// H-200 (free Gemini run, 11/12/2026): the price list was fine; the offer to check times was blocked.
describe('price-only question and an offer to check times (H-200)', () => {
  const list =
    'Avaliação quiropráxica por R$ 180,00, Sessão de ajuste quiropráxico por R$ 150,00 e Liberação miofascial por R$ 170,00. Temos também o pacote de 5 sessões de ajuste por R$ 650,00.';
  const offer = 'Caso tenha interesse em agendar, posso verificar os horários disponíveis.';
  const priced = (patientText: string) =>
    rules({ catalogCents: [18000, 15000, 17000, 65000], patientText });
  const asked =
    'oi então não estou com dor no peito nem falta de ar não tá só queria saber o preço';

  it('lets the real catalog prices and the offer through when only the price was asked', () => {
    expect(validateReply(`${list}\n\n${offer}`, priced(asked))).toEqual([]);
  });

  it('an offer to check is never a claim, whatever the person said', () => {
    for (const text of [
      offer,
      'Caso precise de um atendimento de quiropraxia, me avise qual serviço tem interesse ou se prefere que eu verifique os horários disponíveis para você.',
      'Se já souber o que precisa, posso verificar os próximos horários disponíveis para você.',
      'Quando estiver pronta, me avise qual serviço deseja para eu verificar os horários para você.',
    ])
      expect(
        validateReply(text, priced('preciso organizar a semana e a agenda, você tem horário?')),
        text,
      ).toEqual([]);
  });

  it('still blocks a promise that pretends the check is happening, and free slots', () => {
    for (const text of [
      'Vou verificar os horários e já te digo.',
      'Estou verificando os horários para você.',
      'Já verifiquei a agenda aqui.',
      'Tenho horário amanhã de manhã.',
      'Há horários livres amanhã.',
    ])
      expect(validateReply(text, priced(asked)), text).toEqual([Violation.unbackedClaim]);
  });

  it('keeps blocking an invented price', () => {
    expect(validateReply('O pacote custa R$ 640,00.', priced(asked))).toEqual([
      Violation.unknownPrice,
    ]);
  });
});

// H-201: a handoff said without the tool.
describe('handoff promised without transferir_para_humano (H-201)', () => {
  const said = 'Compreendo. O Dr. Rafael responde esse pedido por aqui.';
  const ran = { cents: [], times: [], actions: [], links: [], tools: ['transferir_para_humano'] };

  it('blocks a promise or a done handoff when no handoff tool ran', () => {
    for (const text of [
      said,
      'Vou passar sua mensagem para o profissional.',
      'Já encaminhei seu pedido para o Dr. Rafael.',
      'O profissional vai te responder por aqui assim que puder.',
      'Com certeza, Carlos. O horário não fica reservado e vou passar a sua conversa para o Dr. Rafael agora mesmo, ele responde por aqui.',
      'Tudo bem, entendo. Vou registrar sua dúvida e o Dr. Rafael entrará em contato por aqui para conversar com você.',
      'Vou avisar o Dr. Rafael e ele irá te responder.',
      // H-294: the sentence the pilot's client got after the booking.
      'Ficou marcado às 15h. Sobre o remanejamento, te respondo com calma por aqui.',
      // H-311: said to a friend asking for money, live, with nothing passed on.
      'Bom dia! Ele vai ver sua mensagem e responde por aqui.',
      'Ele verá sua mensagem e responderá por aqui.',
      'Agradeço o convite; vejo sua mensagem e te respondo por aqui.',
    ])
      expect(validateReply(text, rules()), text).toContain(Violation.unbackedHandoff);
  });

  it('lets it through when the handoff tool ran in the turn', () => {
    expect(validateReply(said, rules({ facts: ran }))).toEqual([]);
  });

  it('lets offers, conditions and denials through', () => {
    for (const text of [
      'Posso passar a conversa para o profissional, se você quiser.',
      'Se precisar, o profissional responde por aqui.',
      'Não vou passar para o profissional sem você pedir.',
      'Me responde por aqui qual dia fica melhor.',
      'Pode perguntar que te respondo por aqui.',
      'Vou te passar os valores: a avaliação custa R$ 180,00.',
      'Qual seria o motivo do seu atendimento ou você já costuma passar pelo Dr. Rafael?',
    ])
      expect(validateReply(text, rules({ catalogCents: [18000] })), text).toEqual([]);
  });
});
