// Panel copy in pt-BR for the four optional details of a service (H-80).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const ServiceDetailsCopy = defineMessages({
  [Locale.ptBR]: {
    detailsSummary: 'O que o paciente precisa saber',
    detailsIntro:
      'Opcional. O assistente usa estas respostas quando perguntam o que levar, como se preparar ou como cancelar.',
    whatToBring: 'O que levar',
    whatToBringPlaceholder: 'Documento com foto, exames recentes',
    preparation: 'Preparo antes',
    preparationPlaceholder: 'Chegue 10 minutos antes',
    preparationHint: 'Só a parte prática. Nada de orientação de saúde.',
    attire: 'Roupa adequada',
    attirePlaceholder: 'Roupa confortável, que permita movimentar',
    cancellation: 'Política de cancelamento',
    cancellationPlaceholder: 'Avise com 24 horas de antecedência',
    cancellationHint: 'Se ficar vazio, vale a política geral do consultório.',
    returnLabel: 'Lembrar o cliente de voltar',
    returnOff: 'Não lembrar',
    returnAfter: (days: number) => `Depois de ${String(days)} dias do último atendimento`,
    returnHint:
      'Uma única mensagem convidando a marcar de novo, só para quem não tem horário marcado e aceitou receber avisos. Precisa estar ligado em Recursos.',
    detailsCount: (filled: number, total: number) =>
      `${String(filled)} de ${String(total)} detalhes`,
  },
  [Locale.enUS]: {},
});
