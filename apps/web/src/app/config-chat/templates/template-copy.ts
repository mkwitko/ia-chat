import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-291: the menu of ready-made templates (pt-BR, for a professional who dislikes settings).

export const TemplateCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'O que você quer fazer?',
    search: 'Buscar',
    searchPlaceholder: 'Buscar: preço, folga, lembrete',
    nothing: 'Não achei com esse nome. Feche e escreva do seu jeito: o assistente entende.',
    back: 'Voltar',
    close: 'Fechar e escrever',
    ownWords: 'Ou diga do seu jeito',
    choose: 'Escolha',
    findPerson: 'Nome ou número',
    noPerson: 'Ninguém com esse nome ou número.',
    noPeople: 'Ninguém para escolher aqui.',
    morePeople: 'Tem mais gente. Escreva o nome para achar.',
    removePerson: (name: string) => `Tirar ${name}`,
    picked: 'Escolhidos',
    nameless: 'Sem nome',
    phoneEnd: (name: string, end: string) => `${name} (final ${end})`,
    chooseDay: 'Escolha o serviço e o dia para ver os horários livres.',
    seeCard: 'Ver como fica',
    noAi: 'Não gasta mensagem do mês.',
    ready: 'Preparei. Confira antes e depois e toque em Aplicar.',
    same: 'Já está assim. Mude algum campo para continuar.',
    loadFailed: 'Não consegui carregar as opções.',
    upTo: (count: number) => `Escolha até ${String(count)}.`,
    gone: 'Isso não existe mais no seu cadastro. Escolha de novo.',
    invalid: 'Algum campo não serve. Confira os valores.',
    failed: 'Não consegui preparar agora. Tente de novo em instantes.',
  },
  [Locale.enUS]: {},
});
