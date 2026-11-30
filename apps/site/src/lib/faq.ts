import { SETUP_GUARANTEE_BUSINESS_DAYS } from '@app/core';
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
    question: 'Quanto tempo leva para começar?',
    answer: `Até ${String(SETUP_GUARANTEE_BUSINESS_DAYS)} dias úteis depois do pagamento. Nós configuramos; você confere no simulador.`,
  },
  {
    question: 'O que conta como uma conversa?',
    answer:
      'As mensagens trocadas com um paciente sem pausa maior que 24 horas. Não importa quantas mensagens.',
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
