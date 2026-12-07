import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { EmojiUse, Formality, ReplyLength } from './setup-api';

// H-70: "Aprender com as minhas conversas". pt-BR, for the professional.

export const ToneLearnCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Importar conversas do WhatsApp',
    lead: 'O jeito mais rápido: o assistente lê as suas mensagens e aprende a escrever como você.',
    why: 'Escolha conversas ou cole mensagens suas. O assistente lê só o que você escreveu, nunca o que o cliente escreveu. Nomes, telefones, datas, horários, valores e endereços são trocados por marcadores antes de sair do sistema, e mensagens sobre saúde ficam de fora. Nada muda até você conferir e usar.',
    open: 'Importar minhas conversas',
    conversations: 'Conversas',
    conversationsEmpty: 'Ainda não há conversas. Cole mensagens suas abaixo.',
    selected: (count: number, max: number) => `${String(count)} de ${String(max)} conversas`,
    pasted: 'Ou cole mensagens suas (uma por linha)',
    pastedHint: 'Copie do seu WhatsApp o que você escreveu. Não cole nada com saúde de cliente.',
    analyze: 'Analisar meu jeito de escrever',
    close: 'Fechar',
    unnamed: 'Sem nome',
    tooFew: (used: number, needed: number) =>
      `Só ${String(used)} mensagens suas serviram (sem saúde e com tamanho bom). Precisamos de pelo menos ${String(needed)}. Escolha mais conversas ou cole mais mensagens.`,
    off: 'Esse recurso não está disponível agora.',
    locked: 'Esse recurso abre depois da 1ª parcela da implantação.',
    limit: 'Muitas análises seguidas. Tente de novo mais tarde.',
    failed: 'Não conseguimos analisar agora. Tente de novo em instantes.',
    summaryTitle: 'O que entendemos do seu jeito',
    suggestedTitle: 'Valores sugeridos',
    formality: {
      [Formality.formal]: 'Educado e formal',
      [Formality.informal]: 'Leve e próximo',
    },
    emoji: {
      [EmojiUse.never]: 'Sem emoji',
      [EmojiUse.sometimes]: 'Emoji de vez em quando',
      [EmojiUse.often]: 'Emoji com frequência',
    },
    length: {
      [ReplyLength.short]: 'Respostas curtas e diretas',
      [ReplyLength.explained]: 'Respostas mais explicadas',
    },
    examplesTitle: 'Exemplos de mensagens',
    examplesHint:
      'Marque só as que representam você. Os marcadores entre colchetes ficam: o assistente não inventa nome nem horário.',
    noExamples: 'Nenhum exemplo serviu.',
    use: 'Usar no Jeito de escrever',
    useHint: 'Preenche os campos abaixo. Confira e toque em Salvar.',
    discard: 'Descartar',
  },
  [Locale.enUS]: {},
});
