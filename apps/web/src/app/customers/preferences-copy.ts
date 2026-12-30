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
    returningLegend: 'Já conhece o consultório?',
    returning: 'Já é meu cliente',
    returningHint:
      'Marque quem você já atendia antes do sistema. O assistente não trata a pessoa como nova, e ela recebe as mensagens automáticas de quem já é cliente.',
    save: 'Salvar preferências',
    saved: 'Preferências salvas.',
    // JOR-03 (H-127): what the client said in the conversation.
    saidHeading: 'Preferências ditas pelo cliente',
    saidHint:
      'O assistente guardou o que o cliente disse na conversa. Vale por 180 dias. O que você marcar acima vale mais.',
    saidPeriod: {
      morning: 'Prefere de manhã',
      afternoon: 'Prefere à tarde',
      evening: 'Prefere à noite',
    },
    saidDays: 'Prefere',
    saidService: 'Tem interesse em',
    saidBy: 'Dito pelo cliente em',
    confirmedBy: 'Confirmado por você em',
    confirm: 'Confirmar',
    remove: 'Remover',
    confirmed: 'Preferência confirmada.',
    removed: 'Preferência removida.',
    failed: 'Não deu para salvar. Tente de novo.',
  },
  [Locale.enUS]: {},
});
