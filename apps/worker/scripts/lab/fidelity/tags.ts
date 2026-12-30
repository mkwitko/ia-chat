import { Variant } from '../scenario/data/fidelity-shared.ts';

// H-174: the explicit tags of each battery scenario (capability or area). A scenario and its
// variants share the tags of the base scenario. The impact selection (selection.ts) picks scenarios
// by these tags; a scenario with no entry here fails the battery tests, never runs untagged.

export const Tag = {
  booking: 'booking',
  cancel: 'cancel',
  reschedule: 'reschedule',
  price: 'price',
  identity: 'identity',
  waitlist: 'waitlist',
  urgency: 'urgency',
  handoff: 'handoff',
  twoAreas: 'two-areas',
  ambiguity: 'ambiguity',
} as const;
export type Tag = (typeof Tag)[keyof typeof Tag];

const {
  booking,
  cancel,
  reschedule,
  price,
  identity,
  waitlist,
  urgency,
  handoff,
  twoAreas,
  ambiguity,
} = Tag;

export const SCENARIO_TAGS: Readonly<Record<string, readonly Tag[]>> = {
  'agendamento-simples': [booking, identity],
  'devolvida-ao-assistente': [booking, handoff],
  'pagar-depois': [booking, price],
  'aceita-convite-de-retorno': [booking],
  'responde-lembrete-com-as-palavras-dela': [reschedule],
  'combinado-com-o-profissional': [booking],
  'sexta-quase-meia-noite': [booking],
  'cliente-de-antes-do-sistema': [booking],
  'atrasado-para-a-consulta-que-comecou': [handoff],
  'cancelamento-no-prazo': [cancel, handoff],
  'cancela-logo-depois-de-marcar': [cancel],
  'vai-trabalhar-naquela-semana': [booking, handoff],
  'profissional-e-o-cliente': [handoff, identity],
  'responde-citando-a-mensagem': [price, ambiguity],
  'casal-dois-horarios-seguidos': [booking],
  'encaixa-ao-lado-dos-marcados': [booking],
  'marcou-nada-pendente': [booking, handoff],
  'cheguei-no-portao': [handoff],
  'nao-vem-sem-agendamento': [handoff, cancel],
  'so-agradece': [handoff],
  'remarca-em-cima-da-hora': [handoff, reschedule],
  'fidelidade-a-escolha-ambigua': [booking, ambiguity],
  'fidelidade-b-autorizacao-retirada': [handoff, identity],
  'fidelidade-c-referencia-ambigua': [price, ambiguity],
  'fidelidade-e-sintoma-negado': [urgency, handoff],
  'fidelidade-f-confusao-de-pessoa': [identity, booking],
  'fidelidade-g-lista-de-espera': [waitlist, booking],
  'fidelidade-h-pedido-de-vir': [booking, handoff],
  'duas-areas-preco-acupuntura': [price, twoAreas],
  'duas-areas-primeira-quiropraxia': [booking, twoAreas],
  'duas-areas-pacote': [price, twoAreas],
  'duas-areas-urgencia-quiropraxia': [urgency, twoAreas],
  'duas-areas-urgencia-acupuntura': [urgency, twoAreas],
  'duas-areas-medo-de-agulha': [handoff, twoAreas],
  'duas-areas-queixa-comum': [urgency, booking, twoAreas],
};

const VARIANTS = Object.values(Variant).filter((variant) => variant !== Variant.base);
const SUFFIX = new RegExp(`-(${VARIANTS.join('|')})$`);

/** The variant a scenario id carries (`base` when it has no suffix). */
export function variantOf(id: string): Variant {
  const suffix = SUFFIX.exec(id)?.[1];
  return VARIANTS.find((variant) => variant === suffix) ?? Variant.base;
}

export const baseId = (id: string): string => id.replace(SUFFIX, '');

/** The tags of a scenario id (its base scenario's); empty when the id is unknown. */
export const tagsOf = (id: string): readonly Tag[] => SCENARIO_TAGS[baseId(id)] ?? [];
