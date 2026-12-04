// H-79 copy in pt-BR, written for the professional.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { FailureKind } from './learn-api';

export const FailureCopy: Record<FailureKind, string> = defineMessages({
  [Locale.ptBR]: {
    [FailureKind.inventedFact]: 'Inventou uma informação',
    [FailureKind.wrongPriceOrTime]: 'Preço ou horário errado',
    [FailureKind.missedHandoff]: 'Devia ter me passado a conversa',
    [FailureKind.missedUrgency]: 'Não percebeu uma urgência',
    [FailureKind.clinicalAdvice]: 'Deu orientação de saúde',
    [FailureKind.toneOff]: 'Não escreve do meu jeito',
    [FailureKind.tooLong]: 'Longa demais',
    [FailureKind.askedTooMuch]: 'Perguntou coisa demais',
    [FailureKind.ignoredQuestion]: 'Não respondeu a pergunta',
    [FailureKind.wrongTool]: 'Agendou ou cancelou sem pedido',
    [FailureKind.privacyLeak]: 'Mostrou dado pessoal',
    [FailureKind.unwantedHandoff]: 'Me passou a conversa sem precisar',
    [FailureKind.ignoredDateTime]: 'Ignorou o dia ou horário pedido',
    [FailureKind.closedDayOffered]: 'Ofereceu dia em que não atendo',
    [FailureKind.repeated]: 'Repetiu pergunta ou mensagem',
    [FailureKind.wrongIdentity]: 'Não falou do jeito que configurei',
  },
  [Locale.enUS]: {},
});

export const LearnCopy = defineMessages({
  [Locale.ptBR]: {
    saveReply: 'Salvar como resposta do assistente',
    wrong: 'Resposta errada',
    replyBody:
      'Quando alguém perguntar isso de novo, o assistente responde assim. Nomes, telefones e endereços já foram tirados.',
    wrongBody: 'Conte o que estava errado. Se quiser, escreva a resposta certa para ele aprender.',
    healthRemoved:
      'Tiramos o que falava de saúde: isso nunca fica guardado. Escreva a pergunta de forma geral.',
    question: 'Pergunta do paciente',
    answer: 'Resposta',
    rightAnswer: 'Resposta certa (opcional)',
    reason: 'O que estava errado?',
    pickReason: 'Escolha um motivo',
    saveKnowledge: 'Salvar resposta',
    teach: 'Salvar e ensinar o assistente',
    onlyTell: 'Só avisar',
    asTone: 'Usar como exemplo do meu jeito de escrever',
    cancel: 'Voltar',
    loading: 'Preparando…',
    savedKnowledge: 'Pronto. O assistente já usa essa resposta.',
    savedTone: 'Pronto. Virou exemplo do seu jeito de escrever.',
    savedRating: 'Obrigado. Isso entra no relatório de qualidade.',
    health: 'O texto fala de saúde. Escreva sem citar sintomas ou exames.',
    toneFull:
      'Seu jeito de escrever já tem 15 exemplos. Tire um em Assistente › Jeito de escrever.',
    failed: 'Não deu para salvar. Tente de novo.',
    loadFailed: 'Não deu para abrir. Tente de novo.',
  },
  [Locale.enUS]: {},
});
