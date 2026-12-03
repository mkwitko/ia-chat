// Panel copy in pt-BR for "Conta" (owner, 26/11/2026): plan, subscription, notices.

import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';
import { PLAN_LABEL } from '../billing/billing-copy';

export const AccountCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Conta',
    intro: 'Seu plano, o pagamento da assinatura e os avisos que você recebe.',
    usage: 'Plano e uso',
    usageValue: (plan: string, used: number, included: number) =>
      `Plano ${PLAN_LABEL[plan] ?? plan} · ${used.toLocaleString(locale)} de ${included.toLocaleString(locale)} conversas este mês`,
    billing: 'Assinatura',
    billingStatus: {
      setup: 'Escolha o plano',
      trial: 'Período de avaliação',
      active: 'Em dia',
      restricted: 'Pagamento pendente',
      cancelled: 'Cancelada',
    },
    billingSetupFee: (feeCents: number, installments: number) =>
      `Escolha o plano. Taxa de implantação de ${formatCents(feeCents)} em ${String(installments)}x sem juros`,
    billingFeeOpen: 'Falta pagar a 1ª parcela da taxa de implantação',
    billingAwaitingActivation: 'Plano escolhido. A mensalidade começa ao ligar o assistente',
    billingFirstMonth: 'Falta o pagamento do primeiro mês',
    notifications: 'Avisos',
    notificationsHint: 'O que chega para você e o que seus clientes recebem',
    referral: 'Indique e ganhe',
    referralHint: 'Seu link para indicar outros profissionais',
  },
  [Locale.enUS]: {},
});
