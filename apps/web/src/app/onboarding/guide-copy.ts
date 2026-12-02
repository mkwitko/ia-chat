// Panel copy in pt-BR for the setup guide over the real screens (owner, 02/12/2026).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const GuideCopy = defineMessages({
  [Locale.ptBR]: {
    label: 'Guia da configuração',
    why: 'Por que isso importa',
    backToStep: 'Voltar para este passo',
    resume: (index: number, total: number) =>
      `Continuar configuração (${String(index)} de ${String(total)})`,
  },
  [Locale.enUS]: {},
});
