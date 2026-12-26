import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// Panel copy in pt-BR for "Datas diferentes" (spec 05, "Dias sob consulta e horários por data";
// H-213 merged "Dias especiais" and "Folgas e férias").

const ON_REQUEST = 'Sob consulta';

export const ExceptionsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Datas diferentes',
    row: 'Folgas, férias, feriados e dias com horário diferente',
    intro:
      'Dias em que a sua semana normal não vale. O assistente segue o que está aqui. Em feriado nacional ele já não oferece horário e passa a conversa para você. Se for atender no feriado, adicione a data como “Horário diferente neste dia”.',
    empty: 'Nenhuma data à vista. Sua semana vale todos os dias.',
    add: 'Adicionar data',
    whatKind: 'O que muda nessa data?',
    kindOff: 'Não vou atender',
    kindOffHint: 'Folga, feriado, viagem ou férias, num dia ou num período.',
    kindHours: 'Horário diferente neste dia',
    kindHoursHint: 'Vale só naquela data e troca o horário da semana.',
    kindOnRequest: ON_REQUEST,
    kindOnRequestHint: 'O assistente não oferece horário: diz que você combina e passa para você.',
    off: 'Não atende',
    vacation: 'Férias',
    onRequest: ON_REQUEST,
    hours: (start: string, end: string) => `Horário diferente: ${start}–${end}`,
    range: (from: string, to: string) => (from === to ? from : `${from} a ${to}`),
    atTimes: (start: string, end: string) => `das ${start} às ${end}`,
    dateLabel: 'Data',
    from: 'Das',
    to: 'Às',
    save: 'Adicionar',
    cancel: 'Cancelar',
    back: 'Voltar',
    remove: 'Remover',
    removed: 'Data removida. A semana normal volta a valer.',
    invalid: 'Escolha a data e confira se o fim vem depois do início.',
    weeklyNote: 'Sob consulta toda semana fica em Horários, em cada dia da semana.',
  },
  [Locale.enUS]: {},
});
