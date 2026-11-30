// Panel copy in pt-BR for what was read from the client's images (H-53).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { IdField } from './readings-api';

export const ReadingsCopy = defineMessages({
  [Locale.ptBR]: {
    documentsHeading: 'Dados lidos de um documento',
    documentsIntro:
      'O cliente mandou a foto de um documento ou carteirinha. Marque o que quer levar para a ficha.',
    fields: {
      [IdField.fullName]: 'Nome',
      [IdField.cpf]: 'CPF',
      [IdField.birthDate]: 'Data de nascimento',
    },
    current: (value: string) => `Na ficha: ${value}`,
    empty: 'Na ficha: vazio',
    accept: 'Levar para a ficha',
    dismiss: 'Descartar',
    saved: 'Ficha atualizada.',
    failed: 'Não conseguimos salvar. Tente de novo.',
  },
  [Locale.enUS]: {},
});
