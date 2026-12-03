import { SpecialtyGroup } from '../assistant/specialty-group';

// H-74, "Biblioteca de perguntas e respostas": ready questions the professional picks and edits.
// Never a price or a time: what changes goes in [brackets] for the professional to fill, or the
// answer says the assistant checks the agenda and the prices.

export interface LibraryItem {
  question: string;
  answer: string;
}

const WHAT_TO_BRING = 'O que devo levar?';
const HOW_MANY = 'Quantas sessões vou precisar?';
const AGE_FROM = '[Escreva a partir de que idade atende.]';

const COMMON: readonly LibraryItem[] = [
  {
    question: 'Tem estacionamento?',
    answer: '[Escreva se tem estacionamento próprio, conveniado ou vaga na rua por perto.]',
  },
  {
    question: 'Como faço para chegar?',
    answer: 'Te mando o endereço certinho. [Escreva um ponto de referência e o andar ou sala.]',
  },
  {
    question: 'Quais formas de pagamento vocês aceitam?',
    answer: '[Escreva as formas aceitas, por exemplo Pix, cartão de débito e crédito.]',
  },
  {
    question: 'Aceita plano de saúde ou convênio?',
    answer:
      '[Escreva quais convênios aceita, ou se o atendimento é particular com recibo para reembolso.]',
  },
  {
    question: 'Qual é a política de cancelamento?',
    answer:
      'Se precisar desmarcar, avise com antecedência para liberarmos o horário para outra pessoa. [Escreva o prazo e o que acontece fora dele.]',
  },
  {
    question: 'Quanto tempo dura o atendimento?',
    answer: 'Depende do serviço. Me diga qual você quer que eu confirmo a duração pela agenda.',
  },
  {
    question: 'Quanto custa?',
    answer: 'Me diga qual atendimento você procura que eu te passo o valor certinho.',
  },
  {
    question: 'Posso remarcar meu horário?',
    answer: 'Pode sim. Me diga um dia que fica melhor que eu vejo os horários livres na agenda.',
  },
  {
    question: 'Preciso chegar antes?',
    answer: '[Escreva se pede para chegar alguns minutos antes, por exemplo para o cadastro.]',
  },
  {
    question: 'Emite nota fiscal ou recibo?',
    answer: '[Escreva se emite nota fiscal, recibo ou os dois, e como a pessoa recebe.]',
  },
];

const BY_GROUP: Readonly<Record<SpecialtyGroup, readonly LibraryItem[]>> = {
  [SpecialtyGroup.chiropractic]: [
    {
      question: 'Como é a primeira consulta?',
      answer:
        'Na primeira consulta conversamos sobre o que está incomodando, fazemos a avaliação e, se for indicado, o primeiro ajuste.',
    },
    {
      question: WHAT_TO_BRING,
      answer:
        'Traga exames de imagem que tiver, como raio-x ou ressonância. [Escreva se pede mais algo.]',
    },
    {
      question: 'Que roupa devo usar?',
      answer: 'Venha com uma roupa confortável, que permita se movimentar bem.',
    },
    {
      question: HOW_MANY,
      answer:
        'Isso só o profissional consegue dizer depois da avaliação, porque cada caso é diferente.',
    },
  ],
  [SpecialtyGroup.physiotherapy]: [
    {
      question: 'Preciso de pedido médico?',
      answer: '[Escreva se o pedido médico é obrigatório ou só necessário para o convênio.]',
    },
    {
      question: WHAT_TO_BRING,
      answer: 'Traga o pedido médico e os exames que tiver. Venha com roupa confortável.',
    },
    {
      question: 'Atende em domicílio?',
      answer: '[Escreva se atende em casa e em quais regiões.]',
    },
    {
      question: HOW_MANY,
      answer: 'Isso é definido na avaliação, de acordo com cada caso.',
    },
  ],
  [SpecialtyGroup.psychology]: [
    {
      question: 'O atendimento é online ou presencial?',
      answer: '[Escreva se atende online, presencial ou os dois, e por qual aplicativo.]',
    },
    {
      question: 'Como é a primeira sessão?',
      answer:
        'A primeira sessão é para nos conhecermos, entender o que você busca e combinar como vai funcionar.',
    },
    {
      question: 'Atende criança ou adolescente?',
      answer: AGE_FROM,
    },
    {
      question: 'O que eu falar fica em sigilo?',
      answer: 'Sim. Tudo o que é conversado nas sessões é sigiloso.',
    },
  ],
  [SpecialtyGroup.nutrition]: [
    {
      question: 'O que devo levar na primeira consulta?',
      answer: 'Traga exames de sangue recentes, se tiver. [Escreva se pede mais algo.]',
    },
    {
      question: 'O retorno está incluído?',
      answer: '[Escreva se o retorno está incluído e em quanto tempo ele acontece.]',
    },
    {
      question: 'Atende online?',
      answer: '[Escreva se atende online e como funciona.]',
    },
    {
      question: 'Vou receber um plano alimentar?',
      answer:
        'O plano é montado pelo profissional depois da consulta, de acordo com o seu objetivo.',
    },
  ],
  [SpecialtyGroup.dentistry]: [
    {
      question: 'Fazem avaliação?',
      answer:
        'Fazemos sim. Na avaliação o profissional vê o que você precisa e explica o tratamento.',
    },
    {
      question: 'Atende criança?',
      answer: AGE_FROM,
    },
    {
      question: 'Atende urgência?',
      answer: '[Escreva se tem horário para urgência e como a pessoa deve avisar.]',
    },
    {
      question: 'Parcela o tratamento?',
      answer: '[Escreva se parcela e em quais formas.]',
    },
  ],
  [SpecialtyGroup.general]: [
    {
      question: 'Como é o primeiro atendimento?',
      answer: '[Escreva em poucas palavras como é o primeiro atendimento.]',
    },
    {
      question: WHAT_TO_BRING,
      answer: '[Escreva o que a pessoa deve trazer, se precisar de algo.]',
    },
    {
      question: 'Atende online ou em domicílio?',
      answer: '[Escreva se atende online ou em casa, e onde.]',
    },
  ],
};

export function libraryOf(group: SpecialtyGroup): LibraryItem[] {
  return [...BY_GROUP[group], ...COMMON];
}

const OPEN = '[';
const CLOSE = ']';

/** "[...]" is a blank the professional has to fill before saving. */
export function hasBlank(text: string): boolean {
  const open = text.indexOf(OPEN);
  return open >= 0 && text.indexOf(CLOSE, open) > open;
}
