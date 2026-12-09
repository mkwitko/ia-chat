import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import type { RecoveryReason } from './recovery-api';

// JOR-05 (H-130): the situations in the professional's words.

export const RecoveryCopy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Uma mensagem para cada situação',
    intro:
      'O assistente vê onde o cliente parou e usa o texto daquela situação. Sem texto confirmado, nada sai nela. Cada situação vai no máximo uma vez a cada 90 dias para o mesmo cliente, e nunca duas sem resposta.',
    reasons: {
      asked_price: 'Perguntou o preço e não marcou',
      slots_not_chosen: 'Viu os horários e não escolheu',
      booking_unfinished: 'Começou a marcar e não terminou',
      cancelled: 'Cancelou e não remarcou',
      no_show: 'Faltou e não remarcou',
      package_finished: 'Terminou o pacote de sessões',
    } satisfies Record<RecoveryReason, string>,
    on: 'Texto confirmado',
    off: 'Não envia',
    open: (title: string) => `Editar: ${title}`,
    textLabel: 'Texto da mensagem',
    textHint:
      'Sugerido pelo sistema; só vale depois que você confirmar. Sem horário e sem preço: o assistente oferece os horários quando o cliente responder.',
    approved: 'Texto confirmado por você.',
    notApproved: 'Ainda não confirmado: nada sai nesta situação.',
    save: 'Confirmar texto e salvar',
    stop: 'Parar de enviar nesta situação',
    useDefault: 'Voltar ao texto sugerido',
    back: 'Voltar às situações',
    timeOrPrice: 'Tire o horário ou o valor do texto. O assistente oferece isso na resposta.',
  },
  [Locale.enUS]: {},
});
