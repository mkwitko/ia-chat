import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-74: "Roteiro de atendimento". pt-BR, for the professional.

export const PlaybookCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Roteiro de atendimento',
    intro:
      'Os passos que o assistente segue para conduzir a conversa, na ordem que você escolher. Escreva como falaria para alguém da recepção.',
    ready: 'Começamos com o roteiro pronto da sua área. Ajuste do seu jeito e toque em Salvar.',
    rulesNote:
      'O assistente segue o roteiro sem quebrar as regras: valores e horários vêm sempre do seu cadastro e da agenda, e ele nunca dá orientação de saúde.',
    stepLabel: (index: number) => `Passo ${String(index + 1)}`,
    stepOn: (index: number) => `Usar o passo ${String(index + 1)}`,
    up: (index: number) => `Subir o passo ${String(index + 1)}`,
    down: (index: number) => `Descer o passo ${String(index + 1)}`,
    remove: (index: number) => `Remover o passo ${String(index + 1)}`,
    add: 'Adicionar passo',
    full: (max: number) => `Até ${String(max)} passos. Junte ou remova um para adicionar outro.`,
    reset: 'Voltar ao roteiro pronto',
    placeholder: 'Ex.: Pergunte o que está incomodando e há quanto tempo',
  },
  [Locale.enUS]: {},
});
