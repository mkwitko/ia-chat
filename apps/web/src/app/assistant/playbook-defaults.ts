import { SpecialtyGroup } from './specialty-group';

// H-74: the ready "Roteiro de atendimento" of each area, for the professional to edit. Short
// instructions in pt-BR; never a price or a time (those come from the profile and the agenda).

const GREET = 'Cumprimente a pessoa pelo nome, se souber, e diga de onde fala.';
const TWO_TIMES = 'Ofereça os 2 horários livres mais próximos e pergunte qual fica melhor.';
const DEPOSIT = 'Se o serviço pede sinal, explique como pagar antes de confirmar o horário.';
const ADDRESS = 'Depois de marcar, mande o endereço e como chegar.';
const COMPLAINT = 'Pergunte o que está incomodando e há quanto tempo, sem avaliar.';

export const DEFAULT_PLAYBOOKS: Readonly<Record<SpecialtyGroup, readonly string[]>> = {
  [SpecialtyGroup.chiropractic]: [
    GREET,
    COMPLAINT,
    'Explique como é a primeira consulta: conversa, avaliação e o primeiro ajuste.',
    TWO_TIMES,
    DEPOSIT,
    ADDRESS,
  ],
  [SpecialtyGroup.physiotherapy]: [
    GREET,
    COMPLAINT,
    'Pergunte se tem pedido médico ou exame e peça para trazer no dia.',
    'Explique que a primeira sessão começa com uma avaliação.',
    TWO_TIMES,
    ADDRESS,
  ],
  [SpecialtyGroup.psychology]: [
    GREET,
    'Pergunte se busca atendimento para si ou para outra pessoa, sem pedir detalhes.',
    'Diga se o atendimento é presencial, online ou os dois, e pergunte a preferência.',
    'Explique que a primeira sessão serve para se conhecerem.',
    TWO_TIMES,
    'Depois de marcar, mande o endereço ou diga que o link chega antes da sessão.',
  ],
  [SpecialtyGroup.nutrition]: [
    GREET,
    'Pergunte qual é o objetivo da pessoa com o acompanhamento.',
    'Peça para trazer exames recentes, se tiver.',
    'Explique como é a primeira consulta e se há retorno incluído.',
    TWO_TIMES,
    ADDRESS,
  ],
  [SpecialtyGroup.dentistry]: [
    GREET,
    'Pergunte o que a pessoa busca: avaliação, limpeza ou outro tratamento.',
    'Se falar de dor forte ou inchaço, ofereça o horário mais próximo.',
    TWO_TIMES,
    DEPOSIT,
    ADDRESS,
  ],
  [SpecialtyGroup.general]: [
    GREET,
    'Pergunte o que a pessoa procura.',
    'Explique como funciona o primeiro atendimento.',
    TWO_TIMES,
    DEPOSIT,
    ADDRESS,
  ],
};
