import { exampleBill } from './example-bill.ts';
import { setupTerms } from './plan-offer.ts';

export interface Faq {
  question: string;
  answer: string;
}

const bill = exampleBill();
const setup = setupTerms();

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
    question: 'O que a implantação inclui?',
    answer: `Configuração por áudio e simulador conferido com você. Se, por motivo nosso, o assistente não estiver atendendo em até ${setup.guaranteeDays} dias úteis, devolvemos os ${setup.fee}.`,
  },
  {
    question: 'Quem paga a Meta?',
    answer: `Você, direto à Meta. Cerca de ${bill.metaAbout} em ${bill.conversations} conversas.`,
  },
  {
    question: 'E se eu quiser parar?',
    answer: 'Cancela no painel, sem multa. Usa até o fim do mês pago.',
  },
  {
    question: 'E numa urgência?',
    answer: 'Indica o SAMU 192 e avisa você na hora.',
  },
];
