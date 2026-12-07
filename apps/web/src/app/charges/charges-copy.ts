// Panel copy in pt-BR for charging a session or package by Pix (H-107).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const CHARGE_BY_PIX = 'Cobrar por Pix';

export const ChargesCopy = defineMessages({
  [Locale.ptBR]: {
    open: CHARGE_BY_PIX,
    title: CHARGE_BY_PIX,
    intro: 'Escolha o que cobrar. O Pix cai direto na sua conta, pela sua chave.',
    session: 'Sessão',
    packages: 'Pacotes',
    sessionsOf: (count: number) => `${String(count)} sessões`,
    noKey: 'Cadastre sua chave Pix para cobrar.',
    keyLink: 'Cadastrar chave Pix',
    nothing: 'Nenhum serviço com preço. Defina os preços em Serviços.',
    made: 'Pix pronto. Envie para o cliente.',
    sendInChat: 'Enviar na conversa',
    sent: 'Enviado. Quando o dinheiro chegar, toque em “Recebi”.',
    sendFailed: 'Não conseguimos enviar. Tente de novo ou copie o código.',
    noConversation:
      'Este cliente ainda não tem conversa. Copie o código e envie por onde preferir.',
    copyCode: 'Copiar o código',
    copied: 'Código copiado. Cole no WhatsApp do cliente.',
    copyFailed: 'Não deu para copiar. Copie o código abaixo:',
    failed: 'Não conseguimos gerar o Pix. Tente de novo.',
    close: 'Fechar',
    pendingTitle: 'Cobranças para confirmar',
    pendingIntro:
      'Confira na sua conta se o Pix chegou e toque em “Recebi”. Nada é confirmado sozinho.',
    received: 'Recebi',
    receivedToast: 'Recebimento anotado.',
    receivedPackage: 'Recebimento anotado. O pacote foi criado na ficha do cliente.',
    undo: 'Desfazer',
    undone: 'Desfeito. A cobrança voltou para a lista.',
    inUse: 'O pacote já teve sessão usada. Ajuste na ficha do cliente.',
    cancel: 'Cancelar cobrança',
    cancelled: 'Cobrança cancelada.',
    failedAction: 'Não conseguimos salvar. Tente de novo.',
    resend: 'Enviar de novo',
  },
  [Locale.enUS]: {},
});
