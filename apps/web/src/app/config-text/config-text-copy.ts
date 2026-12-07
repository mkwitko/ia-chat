import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-109: "Configurar falando". pt-BR, for the owner.

export const ConfigTextCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Configurar falando',
    hint: 'Diga o que quer mudar, e o assistente monta a alteração',
    intro:
      'Escreva do seu jeito. Você confere o antes e o depois, e nada muda até tocar em Aplicar.',
    label: 'Diga o que quer mudar',
    placeholder: 'Ex.: mude sexta para 18h · aumenta a sessão para R$ 200 · não atendo dia 24',
    examples:
      'Serve para horários, preço e duração, folgas, perguntas e respostas e o nome do consultório.',
    send: 'Ver o que vai mudar',
    sending: 'Lendo seu pedido',
    failed: 'Não conseguimos ler o pedido agora. Tente de novo em instantes ou use as telas.',
    previewHeading: 'Isto vai mudar',
    before: 'Antes',
    after: 'Depois',
    apply: 'Aplicar',
    discard: 'Descartar',
    applied: (count: number) =>
      count === 1 ? 'Alteração aplicada.' : `${String(count)} alterações aplicadas.`,
    applyFailed: 'Não deu para aplicar tudo. Confira nas telas o que já mudou e tente de novo.',
    notUnderstoodHeading: 'Não entendi',
    doItByHand: 'Faça pela tela:',
  },
  [Locale.enUS]: {},
});
