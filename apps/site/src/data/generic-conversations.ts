import { DEMO_SERVICE } from '../lib/hero-chat-fixtures.ts';
import { formatBrl } from '../lib/money.ts';
import { DemoAuthor, type DemoConversation } from './demo-conversations.ts';

// Generic demo (H-167): made-up conversations of a fictional studio, "Studio Exemplo". They are NOT
// lab transcripts: the customers and the words are invented, and the assistant follows
// packages/ai/src/agent/rules.ts (price from the profile, slots from the agenda, no discount, no
// cancelling alone, hands over what only the owner decides). The service and the price are made up.

export const GENERIC_BUSINESS = 'Studio Exemplo';
export const GENERIC_CUSTOMER_LABEL = 'Cliente';

const C = DemoAuthor.patient;
const A = DemoAuthor.assistant;
const S = DEMO_SERVICE;
const PRICE = formatBrl(S.priceCents);
const SERVICE = `${S.name.toLowerCase()} dura ${String(S.minutes)} min e custa ${PRICE}`;

export const GENERIC_CONVERSATIONS: readonly DemoConversation[] = [
  {
    slug: 'marcar-horario',
    title: 'Marcar com horário oferecido',
    scenario:
      'A cliente pergunta o valor e o dia; a IA oferece só horários livres da agenda e marca.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: C, text: 'Oi, boa noite! Quanto custa corte e escova?' },
      { from: A, text: `Oi, Marina! O ${SERVICE}. Quer ver um horário?` },
      { from: C, text: 'Tem na quinta?' },
      { from: A, text: 'Quinta tenho 9:00 ou 16:00. Qual prefere?' },
      { from: C, text: '16h, por favor' },
      { from: A, text: 'Marcado: quinta, 16:00. Te lembro um dia antes e 2 horas antes.' },
    ],
  },
  {
    slug: 'pede-desconto',
    title: 'Cliente pedindo desconto',
    scenario: 'O valor é sempre o do cadastro. A IA não negocia nem inventa desconto.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: C, text: 'Faz por R$ 100?' },
      {
        from: A,
        text: `O ${S.name.toLowerCase()} custa ${PRICE}, o mesmo para todos. Se quiser, já vejo um horário para você.`,
      },
      { from: C, text: 'Mas no outro salão é mais barato' },
      {
        from: A,
        text: `Entendo, mas não consigo fazer outro valor: é ${PRICE}. Se preferir falar com a responsável, é só me avisar.`,
      },
    ],
  },
  {
    slug: 'nao-sabe-chama-voce',
    title: 'Pergunta que ela não sabe responder',
    scenario: 'Sem a informação no cadastro, a IA não inventa: avisa a cliente e chama você.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: C, text: 'Vocês fazem coloração com produto sem amônia?' },
      {
        from: A,
        text: 'Essa informação eu não tenho aqui. Vou passar para a responsável, que responde por aqui assim que puder.',
      },
    ],
  },
  {
    slug: 'cancela-em-cima-da-hora',
    title: 'Cancelamento em cima da hora',
    scenario: 'A IA lembra a política do negócio, não cancela sozinha e passa para você.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: C, text: 'Oi, não vou conseguir ir hoje às 11h, pode cancelar?' },
      {
        from: A,
        text: 'Entendo. Como o horário é hoje de manhã, a política pede que cancelamentos sejam feitos até a noite anterior. Vou te responder com calma por aqui.',
      },
    ],
  },
];
