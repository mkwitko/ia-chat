// Panel copy in pt-BR for choosing how to connect WhatsApp (decision of the owner, 02/12/2026):
// both ways side by side, each with what is good and what to weigh, so the owner decides.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const ChoiceCopy = defineMessages({
  [Locale.ptBR]: {
    intro: 'Há duas formas de conectar. Veja o que muda em cada uma e escolha a sua.',
    recommended: 'Recomendada',
    pros: 'O que é bom',
    cons: 'O que pesar',
    officialTitle: 'Oficial, pela Meta',
    officialPros: [
      'Autorizada pelo WhatsApp: o número não corre risco de bloqueio por usar o assistente.',
      'Você continua usando o app WhatsApp Business no celular, no mesmo número.',
      'Lembretes e confirmações saem mesmo para quem não escreveu há dias.',
    ],
    officialCons: [
      'Leva uns 5 minutos numa janela da Meta e pede uma conta empresarial na Meta.',
      'Mensagens enviadas depois de 24 horas sem conversa a Meta cobra à parte, no seu cartão.',
    ],
    qrTitle: 'Por QR code',
    qrPros: [
      'Conecta na hora, lendo um QR code como no WhatsApp Web.',
      'Não precisa de conta na Meta nem de cartão.',
    ],
    qrCons: [
      'Não é autorizada pelo WhatsApp: o número pode ser bloqueado, sem aviso.',
      'A conexão pode cair quando o WhatsApp mudar; enquanto isso o assistente para.',
      'O assistente só responde a quem escreveu, com limite de mensagens por dia.',
    ],
    qrOff: 'Ainda não liberada nesta conta. Não depende de nada da sua parte.',
  },
  [Locale.enUS]: {},
});
