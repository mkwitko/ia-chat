// Panel copy in pt-BR for choosing how to connect WhatsApp (decision of the owner, 02/12/2026):
// both ways side by side, each with what is good and what to weigh, so the owner decides.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

// Mirrors packages/core/src/meta/pricing.ts (the web does not import server code): replies free up
// to 1.000 a month; a reminder or confirmation outside the 24 h window about R$ 0,035 each.
const FREE_REPLIES = '1.000';
const REMINDER_MILLI_CENTS = 3500;
const MILLI_CENTS_PER_CENT = 1000;
const EXAMPLE_REMINDERS = 300;
/** What Meta charges for one reminder or confirmation outside the 24 h window. */
export const REMINDER_COST = 'R$ 0,035';
const exampleCents = (EXAMPLE_REMINDERS * REMINDER_MILLI_CENTS) / MILLI_CENTS_PER_CENT;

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
    officialCons: ['Leva uns 5 minutos numa janela da Meta e pede uma conta empresarial na Meta.'],
    costLabel: 'Custo',
    officialCost: `Responder a quem escreveu é grátis (até ${FREE_REPLIES} respostas por mês). Lembretes e confirmações custam cerca de ${REMINDER_COST} cada: ${String(EXAMPLE_REMINDERS)} no mês dão uns ${formatCents(exampleCents)}, cobrados pela Meta no seu cartão.`,
    qrCost:
      'Sem custo por mensagem. Em troca, há riscos: você lê e aceita antes de gerar o QR code.',
    qrTitle: 'Por QR code',
    qrPros: [
      'Conecta na hora, lendo um QR code como no WhatsApp Web.',
      'Não precisa de conta na Meta nem de cartão, e não tem custo por mensagem.',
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
