import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { PlaybookTemplate } from './playbook-defaults';

// H-77: "Roteiro de atendimento". pt-BR, for the professional.

export const PlaybookCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Roteiro de atendimento',
    intro: 'O caminho que o assistente segue em cada conversa com um paciente novo.',
    whatHeading: 'O que é o roteiro',
    whatBody:
      'É uma lista curta de passos, na ordem em que você quer que a conversa aconteça. Escreva cada passo como falaria para alguém da recepção. O assistente usa as palavras dele, no seu tom.',
    exampleStep: 'Você escreve',
    exampleStepText: 'Pergunte o que está incomodando e há quanto tempo.',
    exampleReply: 'O paciente lê',
    exampleReplyText: 'Me conta o que está te incomodando e desde quando?',
    ready: 'Começamos com o roteiro pronto da sua área. Ajuste do seu jeito e toque em Salvar.',
    rulesNote:
      'O assistente segue o roteiro sem quebrar as regras: valores e horários vêm sempre do seu cadastro e da agenda, e ele nunca dá orientação de saúde.',
    templatesHeading: 'Comece de um modelo',
    templatesHint: 'Escolher um modelo troca os passos abaixo. Nada muda até você salvar.',
    templates: {
      [PlaybookTemplate.area]: {
        label: 'Pronto da sua área',
        body: 'Feito para a sua especialidade.',
      },
      [PlaybookTemplate.quick]: { label: 'Curto e direto', body: 'Só o essencial para marcar.' },
      [PlaybookTemplate.careful]: {
        label: 'Acolhedor',
        body: 'Escuta, explica e tira dúvidas.',
      },
    },
    stepCount: (count: number) => (count === 1 ? '1 passo' : `${String(count)} passos`),
    useTemplate: 'Usar este',
    templateApplied: 'Modelo aplicado. Revise e toque em Salvar.',
    stepsHeading: (count: number, max: number) =>
      `Seus passos (${String(count)} de ${String(max)})`,
    stepLabel: (index: number) => `Passo ${String(index + 1)}`,
    stepOn: (index: number) => `Usar o passo ${String(index + 1)}`,
    onLabel: 'Usar',
    chars: (used: number, max: number) => `${String(used)}/${String(max)}`,
    up: (index: number) => `Subir o passo ${String(index + 1)}`,
    down: (index: number) => `Descer o passo ${String(index + 1)}`,
    remove: (index: number) => `Remover o passo ${String(index + 1)}`,
    add: 'Adicionar passo',
    full: (max: number) => `Até ${String(max)} passos. Junte ou remova um para adicionar outro.`,
    placeholder: 'Ex.: Pergunte o que está incomodando e há quanto tempo',
    emptyTitle: 'Seu roteiro está vazio',
    emptyBody:
      'Sem roteiro, o assistente conversa livremente, sempre dentro das regras. Comece de um modelo ou escreva o primeiro passo.',
    previewHeading: 'Como o assistente vai seguir',
    previewHint: 'Na conversa, nesta ordem. Passos desligados ficam de fora.',
    previewEmpty: 'Nenhum passo ligado: o assistente conversa livremente, dentro das regras.',
  },
  [Locale.enUS]: {},
});

/** The two ends of the journey (owner, 03/12/2026). */
export const FlowCopy = defineMessages({
  [Locale.ptBR]: { start: 'Primeira mensagem', end: 'Agendou' },
  [Locale.enUS]: {},
});
