// Panel copy in pt-BR for "Atualizar" on the agenda (H-237).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const GoogleSyncCopy = defineMessages({
  [Locale.ptBR]: {
    action: 'Atualizar',
    working: 'Atualizando…',
    label: 'Atualizar a agenda com o Google',
    done: 'Agenda atualizada.',
    updated: (count: number) =>
      count === 1
        ? 'Agenda atualizada: 1 atendimento acertado com o Google.'
        : `Agenda atualizada: ${String(count)} atendimentos acertados com o Google.`,
    open: (count: number) =>
      count === 1
        ? '1 atendimento ainda está diferente no Google. Confira o aviso no topo da tela.'
        : `${String(count)} atendimentos ainda estão diferentes no Google. Confira o aviso no topo da tela.`,
    pending: 'Ainda estamos conferindo com o Google. Atualize de novo daqui a pouco.',
    failed: 'Não conseguimos conferir com o Google agora.',
  },
  [Locale.enUS]: {},
});
