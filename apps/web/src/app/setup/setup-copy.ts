import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import {
  BookingInvite,
  EmojiUse,
  Formality,
  OutsideHours,
  ReplyLength,
  SignatureMode,
} from './setup-api';

// Panel copy in pt-BR for the settings screens (spec 10, "Serviços e local" and "Assistente").

export const CommonCopy = defineMessages({
  [Locale.ptBR]: {
    save: 'Salvar',
    saving: 'Salvando…',
    saved: 'Alterações salvas.',
    saveFailed: 'Não conseguimos salvar. Confira os campos e tente de novo.',
    forbidden: 'Só o dono e o profissional podem mudar estas opções.',
    loadFailed: 'Não conseguimos carregar. Confira a conexão e tente de novo.',
    cancel: 'Cancelar',
    edit: 'Editar',
    remove: 'Remover',
    more: 'Mais',
    assistant: 'Assistente',
  },
  [Locale.enUS]: {},
});

export const ServicesCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Serviços e local',
    servicesHeading: 'Serviços',
    emptyTitle: 'Cadastre o que você atende',
    empty: 'Com nome, duração e valor, o assistente responde aos pacientes sem errar o preço.',
    add: 'Adicionar serviço',
    newTitle: 'Novo serviço',
    editTitle: 'Editar serviço',
    editLabel: (name: string) => `Editar ${name}`,
    name: 'Nome do serviço',
    namePlaceholder: 'Consulta de avaliação',
    duration: 'Duração (minutos)',
    price: 'Valor',
    pricePlaceholder: 'R$ 0,00',
    visible: 'O assistente pode informar este serviço aos pacientes',
    hidden: 'Só para você',
    minutes: (value: number) => `${String(value)} min`,
    pricesForbidden:
      'Nesta área o assistente não diz valores. Quando o cliente pergunta quanto custa, ele explica que quem informa é você e oferece passar a conversa para você; o resto da mensagem ele responde normalmente. Os valores abaixo ficam só para você.',
    removeConfirm: (name: string) =>
      `Remover "${name}"? Os agendamentos antigos continuam no histórico.`,
    locationHeading: 'Endereço',
    address: 'Endereço completo',
    addressPlaceholder: 'Rua, número, sala, bairro, cidade',
    arrival: 'Instruções de chegada',
    arrivalPlaceholder: 'Estacionamento, interfone, andar, ponto de referência',
    preview: 'Como o paciente recebe:',
  },
  [Locale.enUS]: {},
});

export const ToneCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Jeito de escrever',
    intro:
      'O assistente escreve como você. Responda às perguntas e cole algumas mensagens reais suas.',
    name: 'Seu nome, como os pacientes conhecem',
    namePlaceholder: 'Dr. Rafael',
    formalityLegend: 'Como você escreve para os pacientes?',
    formality: [
      {
        value: Formality.informal,
        label: 'Leve e próximo',
        body: 'Como numa conversa de WhatsApp.',
      },
      { value: Formality.formal, label: 'Educado e formal', body: 'Sem gírias, mais cerimonioso.' },
    ],
    emojiLegend: 'Você usa emoji?',
    emoji: [
      { value: EmojiUse.never, label: 'Não uso', body: 'Nenhum emoji nas mensagens.' },
      { value: EmojiUse.sometimes, label: 'De vez em quando', body: 'No máximo um por mensagem.' },
      { value: EmojiUse.often, label: 'Uso bastante', body: 'Faz parte do meu jeito de escrever.' },
    ],
    greeting: 'Como você cumprimenta?',
    greetingPlaceholder: 'Oi, tudo bem?',
    farewell: 'Como você se despede?',
    farewellPlaceholder: 'Abraço!',
    lengthLegend: 'Qual o tamanho das respostas?',
    length: [
      { value: ReplyLength.short, label: 'Curtas e diretas', body: 'Uma ideia por mensagem.' },
      {
        value: ReplyLength.explained,
        label: 'Mais explicadas',
        body: 'Com o contexto que a pessoa precisa.',
      },
    ],
    expressions: 'Expressões que você sempre usa (uma por linha)',
    expressionsPlaceholder: 'Combinado\nQualquer coisa me avisa',
    neverWords: 'Palavras que o assistente nunca deve usar (uma por linha)',
    neverWordsHint: 'Se o assistente escrever uma delas, a resposta é barrada antes de sair.',
    signatureLegend: 'Assinatura nas mensagens',
    signature: [
      { value: SignatureMode.none, label: 'Sem assinatura', body: 'A mensagem termina sozinha.' },
      {
        value: SignatureMode.name,
        label: 'Assinar com um nome',
        body: 'Ex.: Equipe do consultório.',
      },
    ],
    signatureName: 'Nome da assinatura',
    outsideLegend: 'Fora do horário de atendimento',
    outside: [
      {
        value: OutsideHours.normal,
        label: 'Responde normalmente',
        body: 'Inclusive marcar horários.',
      },
      {
        value: OutsideHours.nextBusinessDay,
        label: 'Só avisa que você responde no próximo dia útil',
        body: 'Não oferece nem marca horários fora do expediente.',
      },
    ],
    inviteLegend: 'Quando oferecer horários?',
    invite: [
      {
        value: BookingInvite.proactive,
        label: 'Logo de cara',
        body: 'Assim que a pessoa mostra interesse.',
      },
      {
        value: BookingInvite.onRequest,
        label: 'Só quando a pessoa pedir',
        body: 'Antes, só tira a dúvida.',
      },
    ],
    examples: 'Mensagens reais suas (uma por linha, de 5 a 15)',
    examplesHint:
      'Copie do seu WhatsApp respostas que você costuma mandar. Não cole nada com informação de saúde de paciente.',
    examplesCount: (count: number) => `${String(count)} de 15 mensagens`,
  },
  [Locale.enUS]: {},
});

export const KnowledgeCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'O que ele sabe responder',
    intro: 'Perguntas que os pacientes fazem e as respostas que o assistente deve dar.',
    unansweredHeading: 'Perguntas que o assistente não soube',
    unansweredHint:
      'Escreva a resposta e ela entra na base. Da próxima vez, o assistente responde sozinho.',
    answerLabel: (question: string) => `Resposta para: ${question}`,
    answerPlaceholder: 'Escreva a resposta como quer que o paciente receba',
    saveAnswer: 'Aprovar resposta',
    ignore: 'Descartar',
    asked: (count: number) =>
      count === 1 ? 'Perguntada 1 vez' : `Perguntada ${String(count)} vezes`,
    suggest: 'Sugerir uma resposta',
    suggesting: 'Escrevendo...',
    suggestHint:
      'É um rascunho: leia e ajuste antes de aprovar. Valores e horários ficam por conta do perfil e da agenda.',
    suggestFailed: 'Não consegui sugerir agora. Escreva a resposta ou tente de novo.',
    suggestOff: 'A sugestão não está ligada neste ambiente.',
    dismissed: 'Pergunta descartada.',
    baseHeading: 'Respostas cadastradas',
    empty: 'Nenhuma resposta cadastrada ainda. Comece pelas perguntas que os pacientes mais fazem.',
    add: 'Adicionar pergunta',
    question: 'Pergunta',
    questionPlaceholder: 'Tem estacionamento?',
    answer: 'Resposta',
    removeConfirm: 'Remover esta pergunta da base?',
  },
  [Locale.enUS]: {},
});

export const ToneSuggestCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Sugerir o jeito de escrever',
    why: 'O assistente lê só as suas mensagens importadas, sem informação de saúde, e propõe as respostas abaixo. Nada muda até você aceitar e salvar.',
    action: 'Sugerir com IA',
    loading: 'Lendo suas mensagens…',
    empty: 'Ainda não há mensagens suas suficientes no histórico para sugerir.',
    off: 'A sugestão não está disponível agora.',
    failed: 'Não conseguimos sugerir agora. Tente de novo em instantes.',
    formality: {
      [Formality.formal]: 'Você escreve de forma educada e formal.',
      [Formality.informal]: 'Você escreve de forma leve e próxima.',
    },
    emoji: {
      [EmojiUse.never]: 'Você não usa emoji.',
      [EmojiUse.sometimes]: 'Você usa emoji de vez em quando.',
      [EmojiUse.often]: 'Você usa emoji com frequência.',
    },
    greeting: (text: string) => `Você cumprimenta assim: "${text}"`,
    farewell: (text: string) => `Você se despede assim: "${text}"`,
    approveHint: 'Ao aceitar, os campos abaixo são preenchidos. Confira e toque em Salvar.',
    accept: 'Aceitar sugestão',
    discard: 'Descartar',
  },
  [Locale.enUS]: {},
});
