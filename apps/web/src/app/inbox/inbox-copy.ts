// Inbox copy in pt-BR (RN-56): second person, "assistente", never "bot".

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Author, HandoffReason, InboxState, type MessageType } from './inbox-api';

const NEEDS_YOU = 'Precisa de você';
const WITH_ASSISTANT = 'Com o assistente';
const CALL_PATIENT = 'Ligar para o paciente';

export const StateCopy: Record<InboxState, string> = defineMessages({
  [Locale.ptBR]: {
    [InboxState.awaitingApproval]: 'Resposta para aprovar',
    [InboxState.needsYou]: NEEDS_YOU,
    [InboxState.human]: 'Com você',
    [InboxState.assistant]: WITH_ASSISTANT,
  },
  [Locale.enUS]: {},
});

/** Chip on the row and banner in the thread: text first, colour second (RN-55). */
export const HandoffCopy: Record<
  HandoffReason,
  { chip: string; banner: string; told: string; call: string }
> = defineMessages({
  [Locale.ptBR]: {
    [HandoffReason.urgent]: {
      chip: 'Possível urgência',
      call: CALL_PATIENT,
      banner: 'Possível urgência. Veja a conversa agora.',
      // Backed by the worker: the safety mark is only written after the fixed emergency message
      // (SAMU 192, pronto-socorro) was sent (turn.ts `deliver`, tested in turn.test.ts).
      told: 'O assistente já mandou o paciente ligar para o SAMU (192) ou ir ao pronto-socorro.',
    },
    [HandoffReason.askedHuman]: {
      chip: 'Pediu para falar com você',
      call: CALL_PATIENT,
      banner: 'Pediu para falar com você.',
      // The model writes this answer, so nothing guarantees what it said: point at the thread.
      told: 'Leia abaixo o que o assistente respondeu.',
    },
  },
  [Locale.enUS]: {},
});

export const AuthorCopy: Record<Author, string> = defineMessages({
  [Locale.ptBR]: {
    [Author.patient]: 'Paciente',
    [Author.assistant]: 'Assistente',
    [Author.professional]: 'Você',
    [Author.system]: 'Sistema',
  },
  [Locale.enUS]: {},
});

export const TypePreview: Partial<Record<MessageType, string>> = defineMessages({
  [Locale.ptBR]: {
    audio: 'Áudio',
    image: 'Imagem',
    document: 'Documento',
    sticker: 'Figurinha',
    location: 'Localização',
    unsupported: 'Mensagem não suportada',
  },
  [Locale.enUS]: {},
});

export const FilterCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Filtrar conversas',
    all: 'Todas',
    needsYou: 'Para você',
    assistant: 'Assistente',
  },
  [Locale.enUS]: {},
});

export const InboxCopy = defineMessages({
  [Locale.ptBR]: {
    noName: 'Paciente sem nome',
    hint: 'Aqui ficam as conversas do seu WhatsApp. As que precisam de você aparecem primeiro, e urgência vem em vermelho. Toque numa para ler e responder.',
    loadFailed: 'Não conseguimos carregar as conversas.',
    retry: 'Tentar de novo',
    retryHint: 'Confira a internet. Se continuar, fale com a gente em Ajuda.',
    emptyFilter: 'Nenhuma conversa neste filtro.',
    pickOne: 'Nenhuma conversa para abrir ainda. Quando alguém escrever, ela aparece aqui.',
    unread: (count: number) =>
      count === 1 ? '1 mensagem nova' : `${String(count)} mensagens novas`,
    reconnecting: 'Reconectando…',
    you: 'Você: ',
    assistantSaid: 'Assistente: ',
    noMessages: 'Sem mensagens ainda',
    redactedShort: 'Mensagem apagada',
  },
  [Locale.enUS]: {},
});

export const ConversationCopy = defineMessages({
  [Locale.ptBR]: {
    back: 'Conversas',
    loadFailed: 'Não conseguimos abrir esta conversa.',
    notFound: 'Esta conversa não existe mais ou não é do seu consultório.',
    empty: 'Nenhuma mensagem nesta conversa ainda.',
    messages: 'Mensagens da conversa',
    fromPhone: 'Você (celular)',
    imported: 'Do histórico do WhatsApp',
    redacted: 'Mensagem apagada pela política de retenção',
    deleted: 'Apagada no WhatsApp',
    edited: 'Corrigida',
    mediaUnavailable: 'Não foi possível baixar este arquivo. Peça ao paciente para reenviar.',
    mediaPending: 'Baixando o arquivo…',
    audioPlayer: 'Áudio do paciente',
    audioPlayerOwn: 'Áudio enviado por você',
    imageAlt: 'Imagem enviada pelo paciente',
    imageAltOwn: 'Imagem enviada por você',
    openDocument: 'Abrir documento',
    audioNoTranscript: 'Áudio. Sem transcrição.',
    mediaNote: (label: string) => `${label}. Abrir mídia ainda não está disponível no painel.`,
    takeOver: 'Assumir',
    handBack: 'Devolver ao assistente',
    /** The phone's header: the name keeps its room. */
    handBackShort: 'Devolver',
    takeOverHint: 'O assistente para de responder enquanto você estiver com a conversa.',
    handBackHint: 'Você está com a conversa. O assistente não responde até você devolver.',
    controlFailed: 'Não foi possível mudar quem responde.',
    nowYours: 'Agora a conversa está com você. O assistente não responde.',
    nowAssistant: 'A conversa voltou para o assistente.',
    controlLabel: 'Quem responde',
    tookOver: 'Você assumiu a conversa',
    gaveBack: 'Você devolveu a conversa ao assistente',
    handoff: 'O assistente passou a conversa para você',
    safety: 'A conversa foi passada para você por segurança',
    botLoop: 'O assistente parou de responder: parecia um robô respondendo',
    clientUpset: 'O cliente pareceu insatisfeito',
    ownerEcho: 'Você respondeu pelo celular e assumiu a conversa',
    composerLabel: 'Responder ao paciente',
    composerPlaceholder: 'Escreva sua resposta',
    composerHint: 'Ao enviar por aqui, você assume a conversa.',
    replyMyWay: 'Responder do meu jeito',
    replyMyWayHint: 'Enviar a sua resposta assume a conversa: o assistente para de responder.',
    send: 'Enviar',
    sendMineAndTakeOver: 'Enviar a minha e assumir',
    sending: 'Enviando…',
    sendFailed: 'Não enviamos a mensagem. Confira a conexão e tente de novo.',
    offline:
      'Sem conexão. A mensagem não foi enviada, para o paciente não receber uma resposta atrasada.',
  },
  [Locale.enUS]: {},
});

/** One message per `reason` the API gives when the channel refuses a send (what to do, in order). */
export const SendFailureCopy = defineMessages({
  [Locale.ptBR]: {
    recipient_not_allowed:
      'Esse número ainda não pode receber mensagens do número de teste. Cadastre-o na Meta.',
    outside_window:
      'Passou de 24 horas desde a última mensagem do cliente. Use um modelo de mensagem.',
    undeliverable: 'Esse número não está no WhatsApp ou não recebe mensagens. Confira o cadastro.',
    rate_limited: 'Foram muitos envios em pouco tempo. Espere alguns minutos e tente de novo.',
    auth_expired: 'A conexão com o WhatsApp venceu. Reconecte em Mais › WhatsApp.',
    disconnected: 'A conexão com o WhatsApp caiu. Reconecte em Mais › WhatsApp.',
  },
  [Locale.enUS]: {},
});

export const DraftCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Resposta do assistente para você aprovar',
    hint: 'Nada foi enviado ao paciente. Enviar não tira a conversa do assistente.',
    send: 'Enviar esta resposta',
    edit: 'Editar',
    discard: 'Descartar',
    confirmDiscard: 'Descartar esta resposta? O paciente não recebe nada.',
    discarded: 'Resposta descartada.',
    sent: 'Resposta enviada ao paciente.',
    confirmYes: 'Descartar',
    editLabel: 'Texto a enviar',
    sendEdited: 'Enviar texto editado',
    cancelEdit: 'Cancelar',
    failed: 'Não foi possível concluir. Tente de novo.',
    stale: 'Chegou mensagem nova ou a conversa mudou. O rascunho antigo saiu da tela.',
    onApprove: 'Ao aprovar:',
    slotTaken:
      'Esse horário acabou de ser ocupado. Nada foi enviado: edite a resposta ou descarte.',
    actionNotSent:
      'A ação foi feita, mas a mensagem não saiu: chegou mensagem nova ou a conversa mudou. Confira a agenda e responda ao paciente.',
    actionFailed:
      'Não deu para fazer a ação da resposta. Nada foi enviado: edite a resposta ou descarte.',
  },
  [Locale.enUS]: {},
});

export const PushCopy = defineMessages({
  [Locale.ptBR]: {
    alert: 'Notificações desligadas. Você não será avisado quando um paciente precisar de você.',
    enable: 'Ativar',
    denied:
      'O navegador bloqueou as notificações. Libere nas configurações do site e tente de novo.',
    failed: 'Não foi possível ativar as notificações agora.',
    failedHint:
      'O navegador recusou o cadastro. Feche e abra o navegador e tente de novo. Se continuar, fale com a gente em Ajuda.',
  },
  [Locale.enUS]: {},
});
