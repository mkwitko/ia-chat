import { PaymentMethod, ServiceFormat, type BusinessProfile } from '@app/core';

// H-89 (owner, 04/12/2026): the pilot clinic, a chiropractor and acupuncturist, as business data
// only. Name, prices, hours and rules are the owner's; the method and region are paraphrased from
// the clinic's public site. The professional, street and Pix are fictitious; no patient data.

/** Tuesday, 05/01/2027, 08:30 in São Paulo: a working day, so "today" requests are possible. */
export const PILOT_NOW = new Date('2027-01-05T08:30:00-03:00');

export const PILOT = {
  name: 'Ortoprax',
  professional: 'Dr. Bento Exemplo',
  address: 'Rua Fictícia da Ilha, 100, Rio Tavares, Florianópolis (SC)',
  addressNotes: 'No Sul da Ilha. Procure "Ortoprax" no Google Maps ou no Waze.',
  /** Morning slots: by the previous evening (policy text); otherwise at least 2 hours. */
  cancelNoticeMinutes: 120,
} as const;

export const PILOT_SERVICES = [
  {
    id: 'avaliacao',
    name: 'Primeira sessão (quiropraxia ou acupuntura)',
    minutes: 60,
    priceCents: 25_000,
    bookable: true,
  },
  { id: 'ajuste', name: 'Sessão de quiropraxia', minutes: 30, priceCents: 25_000, bookable: true },
  {
    id: 'acupuntura',
    name: 'Sessão de acupuntura',
    minutes: 30,
    priceCents: 25_000,
    bookable: true,
  },
] as const;

/** Tuesday to Thursday, 07:00 to 20:00 (0 = Sunday). */
export const PILOT_HOURS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  2: [[7, 20]],
  3: [[7, 20]],
  4: [[7, 20]],
};

export const PILOT_BUSY: readonly { serviceId: string; start: string }[] = [
  { serviceId: 'ajuste', start: '2027-01-05T09:00:00-03:00' },
  { serviceId: 'ajuste', start: '2027-01-05T10:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-05T14:00:00-03:00' },
  { serviceId: 'ajuste', start: '2027-01-05T17:00:00-03:00' },
  { serviceId: 'acupuntura', start: '2027-01-06T07:00:00-03:00' },
  { serviceId: 'acupuntura', start: '2027-01-06T08:00:00-03:00' },
  { serviceId: 'avaliacao', start: '2027-01-06T18:00:00-03:00' },
  { serviceId: 'ajuste', start: '2027-01-07T07:30:00-03:00' },
  { serviceId: 'ajuste', start: '2027-01-07T12:00:00-03:00' },
];

/** The owner's own welcome text (his greeting, used as the roteiro's first step). */
export const PILOT_WELCOME =
  'Olá! Seja bem-vindo(a) à Ortoprax. 🙏 Muitas pessoas chegam até mim após conviverem por semanas, meses ou até anos com dores e limitações no dia a dia. Meu objetivo é ajudar você a encontrar alívio e mais qualidade de vida. Resultados já na primeira sessão. Me conte: ✅ Seu nome ✅ O que está incomodando hoje ✅ Há quanto tempo isso acontece';

export const PILOT_CANCELLATION =
  'Horário de manhã: cancelar ou remarcar até a noite anterior. Outros horários: pelo menos 2 horas antes (o ideal é 4 horas). Não cobramos sinal. Se a pessoa faltar, perguntamos quando quer remarcar; na falta seguinte a sessão é perdida.';

export const PILOT_PROFILE: BusinessProfile = {
  description: 'Quiropraxia e acupuntura no Sul da Ilha: menos dor, mais movimento.',
  areas: ['acupuntura'],
  paymentMethods: [PaymentMethod.pix],
  cancellationPolicy: PILOT_CANCELLATION,
  welcomeMessage: PILOT_WELCOME,
  packages: [
    { name: 'Pacote de 4 sessões', priceCents: 80_000, sessions: 4 },
    { name: 'Pacote de 10 sessões', priceCents: 180_000, sessions: 10 },
    { name: 'Pacote de 4 sessões para quem vem pelo site', priceCents: 79_000, sessions: 4 },
  ],
  serviceFormats: [ServiceFormat.inPerson],
};

/** Paraphrased from the public site (method, first session, region) and the owner's rules. */
export const PILOT_KNOWLEDGE = [
  'Atendimento: quiropraxia e acupuntura, separadas ou juntas, conforme a avaliação.',
  'Abordagem: menos dor e mais movimento; o objetivo é aliviar a dor e devolver o movimento do dia a dia.',
  'Primeira sessão: conversa sobre a rotina (não só sobre a dor), avaliação com testes de movimento para achar as compensações do corpo e já o primeiro tratamento. Dura cerca de 1 hora; as seguintes, cerca de 30 minutos.',
  'Quem prefere não usar agulhas pode fazer só quiropraxia; o profissional combina isso na avaliação.',
  'Local: Rio Tavares, no Sul da Ilha, em Florianópolis (SC).',
  'Pacotes: 4 sessões por R$ 800,00; 10 sessões por R$ 1.800,00; quem chega pelo site paga R$ 790,00 no pacote de 4 sessões.',
];

/** The pilot's roteiro: welcome, first visit vs return, his handoff and no-show rules. */
export const PILOT_PLAYBOOK = [
  'Na primeira resposta, dê as boas-vindas com a mensagem de boas-vindas do consultório e peça o nome, o que está incomodando e há quanto tempo.',
  'Primeira vez: ofereça a primeira sessão (1 hora). Quem já veio: sessão de quiropraxia ou de acupuntura (30 minutos).',
  'Pedido para hoje (o mesmo dia) ou para dia ou horário fora de terça a quinta, das 7h às 20h: passe a conversa ao profissional.',
  'Quem faltou: pergunte quando quer remarcar e avise com gentileza que, na próxima falta, a sessão é perdida.',
  'Depois de marcar, mande o endereço.',
];
