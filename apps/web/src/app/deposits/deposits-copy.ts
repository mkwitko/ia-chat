// Panel copy in pt-BR for the Pix deposit (H-52): the pending list and the settings.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const DepositsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Sinais para confirmar',
    intro:
      'Confira na sua conta se o Pix chegou e confirme. Só então o cliente recebe a confirmação do horário.',
    emptyTitle: 'Nenhum sinal esperando confirmação',
    empty:
      'Quando um cliente marcar um horário que pede sinal, ele aparece aqui para você confirmar o Pix. Para pedir sinal, informe a chave Pix e o valor.',
    confirmTitle: (amount: string, who: string) => `Confirmar ${amount} de ${who}?`,
    confirmBody:
      'Só confirme se o Pix já apareceu na sua conta. O cliente recebe a confirmação do horário.',
    loadFailed: 'Não conseguimos carregar os sinais. Confira a conexão e tente de novo.',
    pending: (count: number) =>
      count === 1
        ? '1 sinal esperando você confirmar o Pix'
        : `${String(count)} sinais esperando você confirmar o Pix`,
    confirm: 'Recebi o Pix',
    confirming: 'Confirmando…',
    backHome: 'Início',
    confirmed: 'Recebimento confirmado. O cliente vai receber a confirmação.',
    expired: 'O prazo deste sinal acabou e o horário já foi liberado.',
    line: (service: string, when: string) => `${service} · ${when}`,
    until: (time: string) => `Horário reservado até ${time}`,
    unnamed: 'Cliente sem nome',
    receipt: (amount: string) =>
      `Parece o comprovante do sinal de ${amount}. Confira na sua conta e confirme o recebimento.`,
    settingsTitle: 'Sinal por Pix',
    settingsIntro:
      'O cliente paga direto na sua conta, pela sua chave Pix. Você confirma o recebimento depois de conferir na sua conta.',
    settingsLink: 'Chave Pix e valor do sinal',
    pixKey: 'Sua chave Pix',
    pixKind: 'Que tipo de chave Pix você usa?',
    pixKinds: {
      cpf: 'CPF',
      cnpj: 'CNPJ',
      phone: 'Celular',
      email: 'E-mail',
      random: 'Chave aleatória',
    },
    pixKeyPlaceholder: {
      cpf: '000.000.000-00',
      cnpj: '00.000.000/0000-00',
      phone: '(11) 91234-5678',
      email: 'nome@exemplo.com.br',
      random: '00000000-0000-0000-0000-000000000000',
    },
    receiverName: 'Nome de quem recebe',
    city: 'Cidade',
    holdMinutes: 'Quanto tempo o horário fica reservado esperando o Pix',
    minutes: (value: number) => `${String(value)} minutos`,
    refundPolicy: 'Regra de devolução do sinal (opcional)',
    services: 'Valor do sinal por serviço',
    servicesHint: 'Deixe em branco para não pedir sinal naquele serviço.',
    invalidKey: 'Essa não parece uma chave Pix. Confira e tente de novo.',
    invalidAmount: 'Valor inválido. Use, por exemplo, 50 ou 50,00.',
    save: 'Salvar',
    featureOff:
      'O sinal por Pix está desligado em Recursos. Salve a chave e ligue lá quando quiser.',
  },
  [Locale.enUS]: {},
});
