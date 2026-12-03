import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-77: "Biblioteca de perguntas e respostas" in O que ele sabe responder. pt-BR, for the professional.

export const LibraryCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Perguntas prontas para a sua área',
    why: 'As perguntas que os pacientes mais fazem, com uma resposta para você ajustar. Toque em Adicionar, confira o texto e salve.',
    add: 'Adicionar',
    addToBase: 'Adicionar à base',
    fillBlank: 'Troque o texto entre colchetes [ ] pela informação do seu consultório.',
    more: (count: number) => `Ver mais ${String(count)} perguntas`,
    less: 'Ver menos',
    allAdded:
      'Você já adicionou todas as perguntas prontas. Gere novas a partir dos seus serviços.',
    generate: 'Gerar perguntas dos meus serviços',
    generateHint:
      'O assistente lê seus serviços e seu perfil e sugere perguntas. Nada entra na base sem você salvar.',
    generated: 'Sugeridas a partir dos seus serviços',
    generateNone: 'Não surgiram perguntas novas agora.',
    generateFailed: 'Não consegui gerar agora. Tente de novo em instantes.',
  },
  [Locale.enUS]: {},
});
