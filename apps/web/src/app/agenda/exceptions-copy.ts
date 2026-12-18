import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// Panel copy in pt-BR for "Dias especiais" (spec 05, "Dias sob consulta e horários por data").

export const ExceptionsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Dias especiais',
    row: 'Dias sob consulta e horário diferente numa data',
    intro: 'Para o dia em que você combina caso a caso, ou uma semana com horário diferente.',
    onRequestTitle: 'Sob consulta',
    onRequestHint:
      'Nesses dias o assistente não oferece horário: diz que você combina e passa a conversa para você.',
    weekdaysTitle: 'Todo(a)',
    datesTitle: 'Só numa data',
    addDate: 'Adicionar data',
    dateLabel: 'Data',
    noDates: 'Nenhuma data.',
    hoursTitle: 'Horário diferente numa data',
    hoursHint: 'Vale só naquela data e troca o horário da semana.',
    from: 'Das',
    to: 'Às',
    addHours: 'Adicionar horário',
    noHours: 'Nenhuma data com horário diferente.',
    remove: 'Remover',
    invalid: 'Escolha a data e confira se o fim vem depois do início.',
  },
  [Locale.enUS]: {},
});
