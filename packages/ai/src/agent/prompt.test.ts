import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { WELCOME_VERBATIM_MAX, welcomeText, type AgentBusiness } from './business.ts';
import { conversationBlocks, Identity, type AgentProfile, type AgentState } from './prompt.ts';
import { PLATFORM_RULES } from './rules.ts';

const profile = (
  identity: Identity,
  sensitivity: Sensitivity = Sensitivity.health,
): AgentProfile => ({
  identity,
  sensitivity,
  vocabulary: 'paciente',
  assistantName: 'Lia',
  professionalName: 'Dr. Rafael Exemplo',
  specialty: undefined,
  tone: undefined,
  examples: [],
  services: [],
  pricesForbidden: false,
  hours: [],
  cancellationRule: undefined,
  address: undefined,
  arrival: undefined,
  knowledge: [],
});
const state: AgentState = {
  now: 'segunda',
  contactName: undefined,
  appointments: [],
  done: [],
  firstMessage: true,
  summary: undefined,
};
const text = (identity: Identity, sensitivity?: Sensitivity) =>
  conversationBlocks(profile(identity, sensitivity), state)
    .map((block) => block.text)
    .join('\n');

describe('identity modes (owner decision, 24/11/2026)', () => {
  it('assistant: introduces itself as the virtual assistant on the first answer', () => {
    expect(text(Identity.assistant)).toContain(
      'apresentando como Lia, assistente virtual do consultório de Dr. Rafael Exemplo',
    );
  });

  it('clinic: speaks as the front desk without announcing AI', () => {
    const prompt = text(Identity.clinic);
    expect(prompt).toContain('Fale como a recepção do consultório de Dr. Rafael Exemplo');
    expect(prompt).not.toContain('apresentando como Lia');
  });

  it('professional: answers in the first person as the professional', () => {
    const prompt = text(Identity.professional);
    expect(prompt).toContain('Responda em nome de Dr. Rafael Exemplo, em primeira pessoa');
    expect(prompt).toContain('concordam com Dr. Rafael Exemplo'); // H-308
  });

  it('says the e-mail was already asked only when it was (H-95)', () => {
    const asked = conversationBlocks(profile(Identity.assistant), { ...state, emailAsked: true });
    expect(asked.map((block) => block.text).join('\n')).toContain('já perguntou o e-mail');
    expect(text(Identity.assistant)).not.toContain('já perguntou o e-mail');
  });

  it('H-229: a pay-later remark is no handoff; "tudo certo pra hoje?" lists the bookings first', () => {
    const prompt = text(Identity.assistant);
    expect(prompt).toContain('não é pagamento informado nem motivo para transferir');
    expect(prompt).toContain('o pagamento é feito no dia do atendimento');
    expect(prompt).toContain('chame listar_agendamentos_do_paciente antes de responder');
    expect(prompt).toContain('é troca desse agendamento (remarcar), nunca um agendamento novo');
    expect(prompt).toContain('Não retome assunto antigo do histórico, nem queixa');
    expect(prompt).toContain('nunca "não há atendimento" nem "fechado"');
  });

  it('H-228: says the professional handed the conversation back only on that first reply', () => {
    const back = conversationBlocks(profile(Identity.assistant), { ...state, handedBack: true });
    expect(back.map((block) => block.text).join('\n')).toContain('ele a devolveu para você');
    expect(text(Identity.assistant)).not.toContain('ele a devolveu para você');
  });

  it('H-110: the pre-registration is asked once, optional and administrative, only when set', () => {
    const asked = conversationBlocks(profile(Identity.assistant), {
      ...state,
      preregistration: ['a data de nascimento', 'como conheceu o consultório'],
    });
    const prompt = asked.map((block) => block.text).join('\n');
    expect(prompt).toContain('a data de nascimento, como conheceu o consultório');
    expect(prompt).toContain('pode pular');
    expect(prompt).toContain('Nunca pergunte queixa');
    expect(text(Identity.assistant)).not.toContain('Cadastro opcional');
  });

  it("H-99: the full name asked once and today's hours, only when the state has them", () => {
    const today = 'Hoje (terça) há atendimento das 07:00 às 20:00.';
    const blocks = conversationBlocks(profile(Identity.assistant), {
      ...state,
      nameAsked: true,
      triageDone: true,
      today,
    });
    const all = blocks.map((block) => block.text).join('\n');
    expect(all).toContain('já pediu o nome completo');
    expect(all).toContain('A triagem já está feita');
    expect(all).toContain(today);
    expect(text(Identity.assistant)).not.toContain('já pediu o nome completo');
    expect(text(Identity.assistant)).not.toContain('A triagem já está feita');
  });

  it('H-122: the insistence counters reach the state, only the kinds seen', () => {
    const all = conversationBlocks(profile(Identity.assistant), {
      ...state,
      insistence: { discount: 2, out_of_hours: 0 },
    })
      .map((block) => block.text)
      .join('\n');
    expect(all).toContain('pedidos de desconto ou de preço diferente: 2');
    expect(all).not.toContain('não atende no horário pedido');
    expect(text(Identity.assistant)).not.toContain('Contagem do sistema');
  });

  it('H-120: without a name, the choice of a slot asks it before agendar', () => {
    const all = (extra: Partial<typeof state>) =>
      conversationBlocks(profile(Identity.assistant), { ...state, ...extra })
        .map((block) => block.text)
        .join('\n');
    expect(all({})).toContain('peça o nome nessa resposta e só chame agendar depois');
    expect(all({ contactName: 'Ana Souza' })).not.toContain('Você ainda não sabe o nome');
    expect(all({ nameAsked: true })).not.toContain('Você ainda não sabe o nome');
  });

  it('every mode tells the truth when asked directly', () => {
    for (const identity of Object.values(Identity))
      expect(text(identity)).toContain('diga a verdade');
  });
});

describe('care rules in every area (H-69)', () => {
  const EMERGENCY = 'SAMU 192';
  const NO_HEALTH_ADVICE = 'Não dê indicação de saúde';
  const TRIAGE = 'triagem breve';

  it('keeps the emergency path, no health advice and the triage in every segment', () => {
    for (const sensitivity of [Sensitivity.none, Sensitivity.health]) {
      const prompt = text(Identity.assistant, sensitivity);
      for (const rule of [EMERGENCY, NO_HEALTH_ADVICE, TRIAGE]) expect(prompt).toContain(rule);
    }
  });

  it('never comments on questionnaire answers (H-81)', () => {
    expect(text(Identity.assistant)).toContain('questionário de anamnese');
  });

  it('addresses the person by name, never as paciente or cliente', () => {
    const prompt = text(Identity.assistant);
    expect(prompt).toContain('Trate a pessoa pelo nome');
    expect(prompt).not.toContain('Chame quem é atendido');
  });

  it('gives the address in the reply that confirms a new booking (H-238)', () => {
    expect(text(Identity.assistant)).toContain(
      'Na mensagem que confirma um agendamento novo, inclua o endereço',
    );
  });

  it('asks for the name when booking (the first name is enough, H-180) and never asks for the e-mail (H-235)', () => {
    const prompt = text(Identity.assistant);
    expect(prompt).toContain('peça o nome uma vez antes de confirmar');
    expect(prompt).toContain('registrar_email_do_contato');
    expect(prompt).toContain('Não peça o e-mail da pessoa');
  });
});

describe('business profile (M-04)', () => {
  const business = {
    paymentMethods: ['Pix', 'dinheiro'],
    packages: [{ name: '4 sessões', priceCents: 80_000 }],
    team: ['Dr. Rafael Exemplo', 'Dra. Ana Fictícia'],
    otherPlaces: [{ name: 'Sala Centro', address: 'Rua Exemplo, 10' }],
    cancellationPolicy: 'Avise com antecedência.',
    areas: ['Pilates', 'Acupuntura'],
  };
  const withBusiness = (pricesForbidden: boolean) =>
    conversationBlocks({ ...profile(Identity.assistant), pricesForbidden, business }, state)
      .map((block) => block.text)
      .join('\n');

  it('lists packages with their exact price, payment methods, team and other places', () => {
    const prompt = withBusiness(false);
    expect(prompt).toContain('- 4 sessões: R$ 800,00');
    expect(prompt).toContain('Formas de pagamento aceitas: Pix, dinheiro.');
    expect(prompt).toContain('Profissionais: Dr. Rafael Exemplo, Dra. Ana Fictícia.');
    expect(prompt).toContain('Sala Centro: Rua Exemplo, 10.');
    expect(prompt).toContain('Política de cancelamento: Avise com antecedência.');
    expect(prompt).toContain('Também atende nas áreas: Pilates, Acupuntura.');
  });

  it('opens the first reply with the welcome word for word, only on the first message', () => {
    const welcome = { ...business, welcomeMessage: 'Olá! Seja bem-vindo(a).' };
    const blocks = (firstMessage: boolean) =>
      conversationBlocks(
        { ...profile(Identity.assistant), business: welcome },
        { ...state, firstMessage },
      )
        .map((block) => block.text)
        .join('\n');
    expect(blocks(true)).toContain('palavra por palavra');
    expect(blocks(false)).not.toContain('palavra por palavra');
    expect(blocks(false)).toContain('Olá! Seja bem-vindo(a).');
  });

  it('H-94: the code sends the welcome, so the model only continues; none once booked', () => {
    const welcome = { ...business, welcomeMessage: 'Olá! Chegam até mim com dor.' };
    const blocks = (identity: Identity, appointments: string[] = []) =>
      conversationBlocks(
        { ...profile(identity), business: welcome },
        { ...state, firstMessage: true, appointments },
      )
        .map((block) => block.text)
        .join('\n');
    expect(blocks(Identity.clinic)).toContain('Não se apresente');
    expect(blocks(Identity.clinic)).not.toContain('comece dizendo');
    expect(blocks(Identity.professional)).toContain('palavra por palavra');
    const booked = blocks(Identity.assistant, ['Ajuste, 07/01 08:00']);
    expect(booked).not.toContain('palavra por palavra');
    expect(booked).toContain('comece se apresentando');
    expect(booked).toContain('não use a mensagem de boas-vindas');
  });

  it('H-94: the welcome the code sends, in the practice voice outside the professional', () => {
    const of = (welcomeMessage: string, ownVoice = false) =>
      welcomeText({ ...business, welcomeMessage }, ownVoice);
    expect(of('Chegam até mim. Meu objetivo é ajudar.')).toBe(
      'Chegam até nós. Nosso objetivo é ajudar.',
    );
    expect(of('Chegam até mim.', true)).toBe('Chegam até mim.');
    expect(of('Eu atendo com calma.')).toBeNull();
    expect(of('Consulta por R$ 200.')).toBeNull();
    expect(of('Abrimos às 8h.')).toBeNull();
    expect(of('x'.repeat(WELCOME_VERBATIM_MAX + 1))).toBeNull();
  });

  it('drops package prices where the policy forbids prices', () => {
    const prompt = withBusiness(true);
    expect(prompt).toContain('- 4 sessões');
    expect(prompt).not.toContain('R$ 800,00');
  });
});

describe('about the area (H-70)', () => {
  const promptWith = (extra: Partial<AgentBusiness>) =>
    conversationBlocks(
      {
        ...profile(Identity.assistant),
        business: { paymentMethods: [], packages: [], team: [], otherPlaces: [], ...extra },
      },
      state,
    )
      .map((block) => block.text)
      .join('\n');

  it('states format, home area, insurance, audience and preparation', () => {
    const prompt = promptWith({
      serviceFormats: ['presencial', 'a domicílio'],
      homeArea: 'Zona sul',
      insurances: 'Plano Exemplo',
      privateOnly: false,
      reimbursementReceipt: true,
      audience: 'Adultos; não atendemos crianças.',
      preparation: 'Roupa confortável.',
    });
    expect(prompt).toContain('Formato do atendimento: presencial, a domicílio.');
    expect(prompt).toContain('a domicílio em: Zona sul.');
    expect(prompt).toContain('Convênios aceitos: Plano Exemplo.');
    expect(prompt).toContain('Emite recibo para pedir reembolso');
    expect(prompt).toContain('não atendemos crianças');
    expect(prompt).toContain('Roupa confortável.');
  });

  it('says private-only and adds nothing when the fields are empty', () => {
    expect(promptWith({ privateOnly: true })).toContain('só particular, sem convênio');
    const empty = promptWith({});
    expect(empty).not.toContain('Formato do atendimento');
    expect(empty).not.toContain('Convênios');
  });
});

describe('outside hours (H-70)', () => {
  const stateText = (nextDayOnly: boolean) =>
    conversationBlocks(profile(Identity.assistant), { ...state, nextDayOnly })
      .map((block) => block.text)
      .join('\n');

  it('adds the next-business-day rule to the state only when it applies', () => {
    expect(stateText(true)).toContain('não ofereça nem marque horários');
    expect(stateText(false)).not.toContain('não ofereça nem marque horários');
  });
});

describe('latest offer in the state (lab batch 2)', () => {
  const OFFERED = 'consultar_horarios ofereceu por último';
  const blocks = (offers: string[]) =>
    conversationBlocks(profile(Identity.assistant), { ...state, offers })
      .map((block) => block.text)
      .join('\n');

  it('lists the slots the tool offered last, so a later turn can book one', () => {
    expect(blocks(['Avaliação, terça, 05/01, 11:00'])).toContain(OFFERED);
    expect(blocks([])).not.toContain(OFFERED);
  });

  // H-177 to H-180 (live run of 09/12): rules the lab showed the model missing.
  it('the rules never ask the full name as a condition, never bring a price, never judge the deadline', () => {
    const rules = text(Identity.assistant);
    expect(rules).toContain('nunca peça o nome completo como condição para agendar');
    expect(rules).toContain('Nunca traga valor por conta própria');
    expect(rules).toContain('Nunca calcule o prazo por conta própria');
    expect(rules).toContain('dentro_do_prazo_de_cancelamento');
  });
});

describe('H-216: bookings made outside the system', () => {
  it('forbids denying a booking, books a move normally (H-222) and sends payment messages to the professional', () => {
    expect(PLATFORM_RULES).toContain('Nunca negue que existe um agendamento');
    expect(PLATFORM_RULES).toContain(
      'siga o fluxo normal de agendamento, sem confirmar o horário antigo',
    );
    expect(PLATFORM_RULES).toContain('[o profissional respondeu]" que combine o dia e a hora');
    expect(PLATFORM_RULES).toContain(
      'perguntar se pode vir num dia ou horário é pedido de agendamento',
    );
    expect(PLATFORM_RULES).toContain('não transfira só por isso (ele já recebe um aviso)');
    expect(PLATFORM_RULES).toContain('nunca confirme nem negue o pagamento');
  });
});
