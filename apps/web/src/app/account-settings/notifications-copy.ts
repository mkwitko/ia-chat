// Panel copy in pt-BR for Conta › Avisos (owner, 03/12/2026): every notice in one place, in two
// groups, what reaches the professional and what the patients receive.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { REMINDER_COST } from '../whatsapp/choice-copy';

const PAD = 2;
const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many} antes`;

export const NotificationsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Avisos',
    intro: 'Tudo o que o sistema avisa, a você e aos seus clientes, num lugar só.',
    forYou: 'Para você',
    forYouHint: 'O que chega no seu celular e no seu e-mail.',
    forClients: 'Para seus clientes',
    forClientsHint: 'O que o assistente manda sozinho no WhatsApp de cada cliente.',
    push: {
      heading: 'Avisos neste aparelho',
      body: 'Quando um cliente pede para falar com você, há caso de urgência, uma resposta espera sua aprovação ou o WhatsApp cai. O aviso não mostra o texto da conversa.',
      on: 'Ligados neste aparelho.',
      off: 'Desligados neste aparelho. Sem eles, você não fica sabendo quando um cliente precisa de você.',
      blocked: 'O navegador bloqueou. Libere as notificações nas configurações do site.',
      unavailable: 'Este navegador não recebe avisos. Instale o app no celular para receber.',
      enable: 'Ligar avisos',
    },
    confirmation: {
      heading: 'Confirmação do agendamento',
      body: 'Sai logo depois de marcar, sempre. Assim o cliente tem o dia, a hora e o endereço por escrito.',
      always: 'Sempre ligada',
    },
    reminders: {
      heading: 'Lembretes antes do horário',
      body: 'Escolha até 3. Vale para os próximos agendamentos; os que já estão marcados seguem como estavam.',
      none: 'Sem lembretes. O cliente só recebe a confirmação.',
      full: 'Já são 3 lembretes. Desligue um para escolher outro.',
      previewFirst: 'O primeiro lembrete',
      previewNear: 'Os outros lembretes',
      example: 'Exemplo com dados fictícios',
      cost: `No WhatsApp oficial (Meta), o primeiro lembrete que sai fora das 24 horas de conversa custa cerca de ${REMINDER_COST}, cobrados pela Meta no seu cartão. Os outros só saem se a conversa estiver aberta, sem custo. Por QR code não há custo por mensagem.`,
    },
    before: {
      weeks: (count: number) => plural(count, 'semana', 'semanas'),
      days: (count: number) => plural(count, 'dia', 'dias'),
      hours: (count: number) => plural(count, 'hora', 'horas'),
      minutes: (count: number) => plural(count, 'minuto', 'minutos'),
      hoursAndMinutes: (hours: number, minutes: number) =>
        `${String(hours)}h${String(minutes).padStart(PAD, '0')} antes`,
    },
    automatic: {
      on: 'Ligado',
      off: 'Desligado',
      configure: 'Configurar',
      followUp: 'Uma mensagem para quem conversou e não marcou.',
      review: 'Um pedido de avaliação no Google depois do atendimento.',
    },
    failed: 'Não conseguimos salvar. Tente de novo.',
    loadFailed: 'Não conseguimos carregar. Tente de novo.',
  },
  [Locale.enUS]: {},
});
