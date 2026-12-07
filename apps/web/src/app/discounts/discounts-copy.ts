import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// Panel copy for the discounts the assistant may offer (H-112), written for the professional.

export const DiscountsCopy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Descontos',
    intro:
      'O assistente só fala de desconto que estiver aqui, com o valor já calculado. Pedido de outro desconto continua indo para você.',
    rowEmpty: 'Nenhum ainda. Opcional.',
    count: (count: number) => (count === 1 ? '1 desconto' : `${String(count)} descontos`),
    off: 'Desligado em Recursos: o assistente ainda não oferece',
    emptyTitle: 'Ofereça descontos com regra',
    empty:
      'Cadastre um desconto, por exemplo 10% à vista. O assistente só o oferece a quem perguntar e se encaixar na condição.',
    add: 'Adicionar desconto',
    newTitle: 'Novo desconto',
    editTitle: 'Editar desconto',
    editLabel: (title: string) => `Editar o desconto ${title}`,
    removeConfirm: (title: string) => `Remover o desconto "${title}"?`,
    service: 'Vale para',
    allServices: 'Todos os serviços',
    kind: 'Tipo de desconto',
    kindPercent: 'Porcentagem',
    kindFixed: 'Valor em reais',
    percentValue: 'Quantos por cento',
    percentHint: 'De 1 a 99.',
    fixedValue: 'Quanto, em reais',
    condition: 'Condição (opcional)',
    conditionPlaceholder: 'Pagamento à vista',
    conditionHint:
      'O assistente só oferece a quem se encaixar. Sem condição, vale para qualquer pessoa que pedir.',
    active: 'Oferecer este desconto',
    inactive: 'Desligado',
    percentTitle: (percent: number) => `${String(percent)}% de desconto`,
    fixedTitle: (money: string) => `${money} de desconto`,
    noCondition: 'Sem condição',
    pricePlaceholder: 'R$ 0,00',
  },
  [Locale.enUS]: {},
});
