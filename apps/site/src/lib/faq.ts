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
    answer:
      'Com o assistente do consultório. Se perguntarem “é uma pessoa?”, ele responde: “Sou o assistente virtual do consultório.”',
  },
  {
    question: 'Preciso trocar de número?',
    answer:
      'Não. O paciente escreve para o mesmo número de sempre, e você continua respondendo pelo app do WhatsApp Business quando quiser.',
  },
  {
    question: 'Quanto tempo leva para começar?',
    answer: `Até ${String(SETUP_GUARANTEE_BUSINESS_DAYS)} dias úteis depois do pagamento. Nós configuramos; você confere no simulador.`,
  },
  {
    question: 'O que conta como uma conversa?',
    answer:
      'As mensagens trocadas com um paciente sem pausa maior que 24 horas, não importa quantas. Ana pergunta o preço às 9h e marca às 15h: uma conversa. Volta a escrever dois dias depois: outra.',
  },
  {
    question: 'Quem paga a Meta?',
    answer: `A Meta é a dona do WhatsApp e cobra pelas mensagens que o consultório inicia, como lembretes. Você paga direto a ela, no seu cartão: cerca de ${bill.metaAbout} num mês de ${bill.conversations} conversas.`,
  },
  {
    question: 'E se eu quiser parar?',
    answer:
      'Cancela no painel, sem multa. Cancelou no dia 10: o assistente segue atendendo até o fim do mês já pago.',
  },
];
