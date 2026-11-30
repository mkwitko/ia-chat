// Panel copy in pt-BR for "Reativar clientes" (H-57): the list the owner reviews and sends.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const ReactivationCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Reativar clientes',
    back: 'Clientes',
    intro:
      'Quem não volta há um tempo. Confira a lista, tire quem você não quer incomodar e envie um convite. Nada sai sem você tocar em enviar.',
    loadFailed: 'Não conseguimos carregar a lista. Confira a conexão e tente de novo.',
    daysLegend: 'Sem visita há',
    days: (count: number) => `${String(count)} dias`,
    empty:
      'Ninguém para reativar agora. Só aparecem clientes que já compareceram, aceitaram receber novidades e não têm nada marcado.',
    lastVisit: (date: string) => `Última visita em ${date}`,
    unnamed: 'Cliente sem nome',
    selectAll: 'Marcar todos',
    selectNone: 'Desmarcar todos',
    selected: (count: number) =>
      count === 1 ? '1 cliente marcado' : `${String(count)} clientes marcados`,
    cost: (amount: string) =>
      `Custo estimado: ${amount}. A Meta cobra no cartão da sua conta do WhatsApp, por mensagem enviada.`,
    send: (count: number) => (count === 1 ? 'Enviar convite' : `Enviar ${String(count)} convites`),
    sending: 'Enviando…',
    confirmTitle: (count: number) =>
      count === 1
        ? 'Enviar convite para 1 cliente?'
        : `Enviar convite para ${String(count)} clientes?`,
    confirmBody:
      'Cada um recebe uma mensagem. Quem pediu para parar de receber ou já recebeu um convite recentemente não recebe.',
    cap: (limit: number) =>
      `Mostramos os ${String(limit)} que estão há mais tempo sem voltar. Depois de enviar, a lista traz os próximos.`,
    done: (count: number) =>
      count === 1 ? '1 convite enviado.' : `${String(count)} convites enviados.`,
    skipped: (count: number) =>
      count === 1
        ? '1 cliente ficou de fora: pediu para parar, já recebeu ou marcou horário.'
        : `${String(count)} clientes ficaram de fora: pediram para parar, já receberam ou marcaram horário.`,
    held: (count: number) =>
      count === 1
        ? '1 conversa está com você no atendimento. Devolva ao assistente para enviar.'
        : `${String(count)} conversas estão com você no atendimento. Devolva ao assistente para enviar.`,
    blocked:
      'A conexão por QR code não envia convites: esse envio exige o WhatsApp oficial com a mensagem aprovada pela Meta.',
    failed:
      'Não foi possível enviar. A mensagem de convite ainda pode não estar aprovada pela Meta, ou o WhatsApp oficial não está conectado. Nada foi cobrado. Fale com a gente em Ajuda.',
    saveFailed: 'Não conseguimos salvar. Tente de novo.',
  },
  [Locale.enUS]: {},
});
