import { SpecialtyGroup } from './specialty-group';

// H-77: the ready "Roteiro de atendimento" of each area, for the professional to edit. Short
// instructions in pt-BR; never a price or a time (those come from the profile and the agenda).

// H-100 (owner's gold labels): greet by the time of day; slots in the same reply as the request.
const GREET =
  'Cumprimente com bom dia, boa tarde ou boa noite, pelo nome se souber, e diga de onde fala.';
const TWO_TIMES =
  'Quando a pessoa quiser marcar, ofereça já os 2 horários livres mais próximos e pergunte qual fica melhor.';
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

/** Owner, 03/12/2026: ready roteiros to start from; the area's one first. */
export const PlaybookTemplate = { area: 'area', quick: 'quick', careful: 'careful' } as const;
export type PlaybookTemplate = (typeof PlaybookTemplate)[keyof typeof PlaybookTemplate];

const FIXED_TEMPLATES: Readonly<Record<Exclude<PlaybookTemplate, 'area'>, readonly string[]>> = {
  [PlaybookTemplate.quick]: [
    GREET,
    'Pergunte o que a pessoa procura, em uma frase.',
    TWO_TIMES,
    'Confirme o horário escolhido e se despeça.',
  ],
  [PlaybookTemplate.careful]: [
    GREET,
    'Agradeça o contato e pergunte como pode ajudar.',
    'Escute o que a pessoa conta antes de falar de horário.',
    'Explique como funciona o primeiro atendimento e tire as dúvidas.',
    TWO_TIMES,
    DEPOSIT,
    ADDRESS,
    'No fim, pergunte se ficou alguma dúvida.',
  ],
};

/** The steps of a ready roteiro; `area` follows the owner's specialty group. */
export function templateSteps(template: PlaybookTemplate, group: SpecialtyGroup): string[] {
  return [
    ...(template === PlaybookTemplate.area ? DEFAULT_PLAYBOOKS[group] : FIXED_TEMPLATES[template]),
  ];
}
