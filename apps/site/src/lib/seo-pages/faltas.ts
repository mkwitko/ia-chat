import { PageGroup, type SeoPage } from './types.ts';

export const faltas = {
  group: PageGroup.problemas,
  slug: 'faltas-e-no-show',
  title: 'Faltas e no-show: como reduzir',
  description:
    'Paciente que não aparece deixa o horário vazio. Lembretes e confirmação pelo WhatsApp ajudam a saber antes e a reencaixar.',
  h1: 'O paciente não veio e o horário ficou vazio.',
  lede: 'Cada falta é uma hora sem atendimento e sem receita. Boa parte delas não é má-fé: a pessoa esqueceu, ou o dia apertou e ninguém perguntou se ela ainda vinha.',
  sections: [
    {
      heading: 'Saber antes é metade da solução',
      paragraphs: [
        'Uma falta descoberta na hora da consulta não tem remédio. Uma falta descoberta no dia anterior ainda pode virar remarcação ou um encaixe de quem estava na espera.',
      ],
    },
    {
      heading: 'O que o assistente faz',
      paragraphs: ['Com a agenda ligada, ele cuida da rotina que costuma ficar para depois.'],
      bullets: [
        'Manda o lembrete no WhatsApp antes da consulta.',
        'Pergunta se o paciente vem e registra a resposta.',
        'Se o paciente pede para remarcar, oferece horários livres e atualiza a agenda.',
        'Segue a sua política de cancelamento, com o prazo de desmarcação que você escolheu.',
        'Mostra no painel quem confirmou e quem não respondeu, para você decidir o que fazer.',
      ],
    },
    {
      heading: 'O que ele não faz',
      paragraphs: [
        'Ele não pressiona nem ameaça o paciente, e não cobra nada que você não tenha configurado. Para quem já faltou antes, veja também a cobrança de sinal.',
      ],
    },
  ],
} as const satisfies SeoPage;
