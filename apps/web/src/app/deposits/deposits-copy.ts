// Panel copy in pt-BR for the Pix deposit (H-52): the pending list and the settings.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const DepositsCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Sinais para confirmar',
    intro:
      'Confira na sua conta se o Pix chegou e confirme. Só então o cliente recebe a confirmação do horário.',
    empty: 'Nenhum sinal esperando confirmação.',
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
    settingsTitle: 'Pagamento antecipado',
    settingsIntro:
      'Escolha se o cliente paga antes da consulta. O dinheiro cai direto na sua conta, pela sua chave Pix.',
    settingsLink: 'Pagamento antecipado e chave Pix',
    modeLegend: 'O cliente paga antes?',
    modeNone: 'Não cobrar antes',
    modeNoneBody: 'O cliente paga na consulta, como hoje.',
    modeDeposit: 'Cobrar um sinal',
    modeDepositBody: 'Uma parte do valor, para garantir o horário.',
    modeFull: 'Cobrar o valor inteiro',
    modeFullBody: 'O preço do serviço, como está no seu catálogo.',
    kindLegend: 'Como calcular o sinal',
    kindFixed: 'Valor fixo',
    kindPercent: 'Porcentagem do preço',
    fixedAmount: 'Valor do sinal',
    percentAmount: 'Porcentagem do preço do serviço',
    amountHint: 'Deixe em branco para pedir sinal só nos serviços que tiverem valor abaixo.',
    serviceAmountHint: 'Em branco, vale o valor acima.',
    percentOf: (price: string) => `do preço de ${price}`,
    requiredLegend: 'O horário depende do pagamento?',
    requiredYes: 'Só confirma depois do pagamento',
    requiredYesBody: 'O horário fica reservado por um tempo. Sem pagamento, ele é liberado.',
    requiredNo: 'Confirma na hora, pagar é opcional',
    requiredNoBody: 'O cliente recebe o código Pix, mas o horário não depende dele.',
    methodsLegend: 'Formas de pagamento',
    methodPix: 'Pix',
    methodCard: 'Cartão',
    soon: 'em breve',
    receiverLegend: 'Para onde vai o dinheiro',
    invalidPercent: 'Porcentagem inválida. Use um número de 1 a 100.',
    pixKey: 'Sua chave Pix',
    pixKeyHint: 'CPF, CNPJ, celular com +55, e-mail ou chave aleatória.',
    receiverName: 'Nome de quem recebe',
    city: 'Cidade',
    holdMinutes: 'Quanto tempo o horário fica reservado esperando o Pix',
    minutes: (value: number) => `${String(value)} minutos`,
    refundPolicy: 'Regra de devolução do sinal (opcional)',
    services: 'Sinal diferente por serviço (opcional)',
    invalidKey: 'Essa não parece uma chave Pix. Confira e tente de novo.',
    invalidAmount: 'Valor inválido. Use, por exemplo, 50 ou 50,00.',
    save: 'Salvar',
    featureOff:
      'O pagamento antecipado está desligado em Recursos. Salve aqui e ligue lá quando quiser.',
  },
  [Locale.enUS]: {},
});
