import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-128: the setup check card (Início, Meu consultório, simulator). The issue texts come from
// the server; this is only the frame around them.

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

export const SetupCheckCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Confira sua configuração',
    blocked: (count: number) =>
      `Falta resolver ${plural(count, 'item', 'itens')} para ligar o assistente. Toque em cada um para corrigir.`,
    warnings: (count: number) =>
      `${plural(count, 'ponto', 'pontos')} para conferir. Nada disso desliga o assistente.`,
    blocker: 'Impede ligar',
    warning: 'Vale conferir',
    fix: 'Corrigir',
    more: (count: number) => `Ver ${plural(count, 'outro ponto', 'outros pontos')}`,
  },
  [Locale.enUS]: {},
});
