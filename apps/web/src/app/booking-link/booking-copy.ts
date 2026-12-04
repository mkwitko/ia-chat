import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-83: the client's booking page. pt-BR, for the person booking (never "paciente").

export const PublicBookingCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Marque seu horário',
    service: 'Serviço',
    minutes: (value: number) => `${String(value)} min`,
    depositNote: 'Para este serviço, confirme pelo WhatsApp.',
    depositAction: 'Falar no WhatsApp',
    noDays: 'Sem horários livres nos próximos 14 dias. Fale com a gente pelo WhatsApp.',
    noSlots: 'Sem horários livres neste dia.',
    slotsFailed: 'Não conseguimos buscar os horários. Tente de novo.',
    retry: 'Tentar de novo',
    summary: (day: string, time: string) => `${day}, às ${time}`,
    confirm: 'Marcar este horário',
    taken: 'Esse horário acabou de ser ocupado. Escolha outro.',
    failed: 'Não conseguimos marcar. Confira a internet e tente de novo.',
    doneTitle: 'Horário marcado!',
    done: (service: string, when: string) => `${service}: ${when}. Até lá!`,
    bookedTitle: 'Você já marcou por este link',
    rebook: 'Para remarcar ou cancelar, fale com a gente pelo WhatsApp.',
    closedTitle: 'Este link não está mais aberto',
    closed: 'O prazo de 7 dias acabou. Peça um novo link pelo WhatsApp.',
    invalidTitle: 'Link não encontrado',
    invalid: 'Confira se o link está completo ou peça um novo pelo WhatsApp.',
  },
  [Locale.enUS]: {},
});
