// Panel copy in pt-BR for the client's preferences (H-80).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const PreferencesCopy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Preferências',
    hint: 'O assistente chama o cliente pelo nome certo e oferece primeiro os horários que ele prefere. Os horários continuam vindo da sua agenda.',
    callName: 'Como prefere ser chamado',
    callNamePlaceholder: 'Zé',
    periodLegend: 'Período preferido',
    periods: { any: 'Tanto faz', morning: 'Manhã', afternoon: 'Tarde', evening: 'Noite' },
    weekdaysLegend: 'Dias preferidos',
    weekdaysHint: 'Nenhum marcado: qualquer dia.',
    weekdays: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    weekdayNames: ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'],
    save: 'Salvar preferências',
    saved: 'Preferências salvas.',
  },
  [Locale.enUS]: {},
});
