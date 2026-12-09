// Panel copy in pt-BR for the self-diagnosis notices (H-175, H-176): second person, no jargon,
// always what to do. No patient name or message ever appears here (RN-38).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const OPEN_CONVERSATIONS = 'Abrir conversas';

export const DiagnosisCopy = defineMessages({
  [Locale.ptBR]: {
    openAgenda: 'Abrir na agenda',
    more: (extra: number) => `Há mais ${String(extra)} avisos.`,
    kinds: {
      tool_errors: {
        message:
          'O assistente falhou várias vezes ao agendar ou consultar horários hoje. Confira se algum paciente ficou sem resposta.',
        action: OPEN_CONVERSATIONS,
      },
      handoff_spike: {
        message:
          'O assistente passou para você muito mais conversas do que o normal nas últimas 24 horas. Vale conferir.',
        action: OPEN_CONVERSATIONS,
      },
      send_failures: {
        message:
          'Várias respostas não chegaram aos pacientes pelo WhatsApp. Confira se o WhatsApp está conectado.',
        action: 'Conferir WhatsApp',
      },
      calendar_errors: {
        message:
          'O assistente não conseguiu consultar o seu Google Agenda várias vezes. Enquanto isso ele não marca horários: passa o paciente para você.',
        action: 'Ver Google Agenda',
      },
      slow_replies: {
        message:
          'O assistente está demorando mais que o normal para responder. Se continuar, fale com o suporte.',
        action: OPEN_CONVERSATIONS,
      },
      stuck_conversations: {
        message:
          'Há pacientes esperando resposta há horas. Abra as conversas e responda você mesmo.',
        action: OPEN_CONVERSATIONS,
      },
    },
    divergences: {
      event_missing:
        'Um atendimento marcado não está mais no seu Google Agenda. Abra a agenda e confira o horário.',
      time_moved:
        'Um atendimento foi mudado de horário no Google Agenda e não bate com o painel. Abra a agenda e confira.',
      cancelled_still_in_google:
        'Um atendimento cancelado ainda aparece no seu Google Agenda. Abra a agenda e apague o evento por lá.',
      double_booked:
        'Há um compromisso seu no Google Agenda no mesmo horário de um atendimento marcado. Abra a agenda e resolva com o paciente.',
    },
    divergenceFallback:
      'O painel e o seu Google Agenda estão diferentes em um atendimento. Abra a agenda e confira.',
  },
  [Locale.enUS]: {},
});
