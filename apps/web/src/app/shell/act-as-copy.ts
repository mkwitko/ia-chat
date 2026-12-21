import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-209: the operator inside a client's panel (full owner view, debugging).
export const ActAsCopy = defineMessages({
  [Locale.ptBR]: {
    inside: (name: string) =>
      `Você está no painel de ${name}, como operador. As alterações ficam registradas no nome do operador.`,
    leave: 'Sair do painel do cliente',
    open: 'Abrir o painel do cliente',
  },
  [Locale.enUS]: {},
});
