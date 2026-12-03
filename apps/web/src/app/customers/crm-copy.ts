// Panel copy in pt-BR for tags and the private note of a client (H-58, recurso `crm`).

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const CrmCopy = defineMessages({
  [Locale.ptBR]: {
    tagsHeading: 'Etiquetas',
    tagsHint:
      'Palavras curtas só suas, como “retorno mensal” ou “convênio”. Servem para filtrar a lista de clientes.',
    tagsEmpty: 'Nenhuma etiqueta ainda.',
    tagLabel: 'Nova etiqueta',
    tagAdd: 'Adicionar',
    tagRemove: (tag: string) => `Tirar a etiqueta ${tag}`,
    tagsFull: 'Você já usou o máximo de etiquetas neste cliente. Tire uma para colocar outra.',
    notesHeading: 'Anotação particular',
    notesLabel: 'Anotação',
    notesHint:
      'Só você vê. Não escreva queixa, diagnóstico nem dado de saúde: isso fica só na conversa. Aqui vão lembretes do dia a dia, como “veio por indicação da irmã”. Horário preferido e apelido ficam em Preferências.',
    notesSave: 'Salvar anotação',
    notesSaved: 'Anotação salva.',
    filterTags: 'Filtrar por etiqueta',
    filterAnyTag: 'Qualquer etiqueta',
  },
  [Locale.enUS]: {},
});
