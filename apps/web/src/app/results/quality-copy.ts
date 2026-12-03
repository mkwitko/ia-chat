// Panel copy in pt-BR for Resultados › Qualidade da semana (H-59), written for the professional.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const TITLE = 'Qualidade da semana';

export const QualityCopy = defineMessages({
  [Locale.ptBR]: {
    title: TITLE,
    hint: 'Toda segunda-feira o assistente confere a semana que passou e mostra onde ele pode melhorar.',
    link: TITLE,
    back: 'Resultados',
    loadFailed: 'Não conseguimos carregar o relatório.',
    empty: 'O primeiro relatório aparece na próxima segunda-feira, com a semana que passou.',
    week: (start: string) => `Semana de ${start}`,
    unanswered: { title: 'Conversas sem resposta' },
    validationBlocks: { title: 'Respostas que o assistente deixou para você' },
    suggestionsTitle: 'Perguntas para ensinar ao assistente',
    suggestionsHint:
      'Clientes perguntaram e o assistente não soube responder. Escreva a resposta uma vez e ele passa a responder sozinho.',
    suggestionsEmpty: 'Nenhuma pergunta sem resposta nesta semana.',
    times: (count: number) => (count === 1 ? '1 vez' : `${String(count)} vezes`),
    answer: 'Responder na base de conhecimento',
    reviewTitle: 'Qualidade das respostas',
    reviewHint:
      'Toda segunda, uma avaliação automática lê até 20 conversas da semana e marca as respostas que você corrigiria.',
    reviewEmpty: 'A primeira avaliação aparece na próxima segunda-feira.',
    trendLabel: 'Respostas aprovadas por semana',
    weekScore: (start: string, passed: number, reviewed: number) =>
      `${start}: ${String(passed)} de ${String(reviewed)} conversas sem erro`,
    topTitle: 'Erros mais comuns',
    topEmpty: 'Nenhum erro marcado nesta semana.',
    worstTitle: 'Conversas para revisar',
    noName: 'Sem nome',
  },
  [Locale.enUS]: {},
});
