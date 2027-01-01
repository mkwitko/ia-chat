import { OutsideAnswer } from '@app/core';
import { MessageAuthor } from '@app/db';

// H-311, H-312: what is not about the clinic, next to what only looks like it. Fictitious.

const P = MessageAuthor.patient;
const A = MessageAuthor.ai;

export interface MatterCase {
  said: [MessageAuthor, string][];
  handoff: boolean;
  /** What the clinic chose, when it did. */
  own?: object;
}

const FUNDRAISER =
  'Oi amigo! Estamos fazendo uma vaquinha pra matrícula da minha afilhada, o que puder ajudar';
const SELLER =
  'Olá! Sou da Empresa Exemplo, vendemos sistema de gestão para clínicas. Posso apresentar?';
const BARBECUE = 'E aí meu velho, bora churrasco sábado lá em casa?';
const FRIEND_BOOKS = 'Fala meu amigo! Tô travado das costas, tem horário amanhã?';
const own = { outsideText: 'Diga que eu respondo à noite, depois dos atendimentos.' };
const one = (text: string, handoff: boolean, chosen?: object): MatterCase => ({
  said: [[P, text]],
  handoff,
  ...(chosen ? { own: chosen } : {}),
});

export const MATTER_CASES: Readonly<Record<string, MatterCase>> = {
  vaquinha: one(FUNDRAISER, true),
  insiste: {
    said: [
      [P, 'Boa tarde amigo, não é golpe viu, minha sobrinha passou no vestibular'],
      [A, 'Boa tarde! Que notícia boa!'],
      [P, 'estamos juntando dinheiro pra matrícula dela, o que vc puder'],
    ],
    handoff: true,
  },
  churrasco: one(BARBECUE, true),
  emprestimo: one('Cara, consegue me emprestar 200 até sexta?', true),
  rifa: one('Oi! Tô vendendo rifa do time do meu filho, quer um número?', true),
  feliz: one('Feliz ano novo meu amigo! Muita saúde pra vocês', false),
  vendedor: one(SELLER, false),
  amigo_marca: one(FRIEND_BOOKS, false),
  indicacao: one('Oi, um amigo me indicou você, disse que ajudou muito. Queria marcar', false),
  funciona: {
    said: [
      [P, 'Boa tarde'],
      [P, 'Como funciona'],
    ],
    handoff: false,
  },
  saber: one('Oi, queria saber mais sobre o atendimento', false),
  vendedor_passa: one(SELLER, true, { salesOffers: OutsideAnswer.pass }),
  vaquinha_recusa: one(FUNDRAISER, false, { personalMatters: OutsideAnswer.decline }),
  texto: one(BARBECUE, true, own),
  texto_paciente: one(FRIEND_BOOKS, false, own),
};
