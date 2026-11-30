import { exampleBill } from './example-bill.ts';

export interface Faq {
  question: string;
  answer: string;
}

const bill = exampleBill();

/**
 * The remaining objections (founder/landing-copy.md, section 10, with the owner's decisions of
 * 30/11/2026). Values come from PLANS and the offer, never typed here.
 */
export const FAQS: readonly Faq[] = [
  {
    question: 'O paciente fala com um robô?',
    answer: 'Com o assistente do consultório. Se perguntarem, ele diz que é virtual.',
  },
  {
    question: 'Preciso trocar de número?',
    answer: 'Não. Você continua no app do WhatsApp Business.',
  },
  {
    question: 'É difícil de usar?',
    answer: 'Não. Nós configuramos; você aprova pelo celular.',
  },
  {
    question: 'Tem teste grátis?',
    answer: 'Não. Antes de pagar, você vê o simulador com os seus serviços.',
  },
  {
    question: 'Quem paga a Meta?',
    answer: `Você, direto à Meta. Cerca de ${bill.metaAbout} em ${bill.conversations} conversas.`,
  },
  {
    question: 'E se eu quiser parar?',
    answer: 'Cancela no painel, sem multa. Usa até o fim do mês pago.',
  },
];
