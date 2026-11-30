// Panel copy in pt-BR for "Conta" (owner, 26/11/2026): plan, subscription, notices and look.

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
      setup: 'Falta o primeiro pagamento',
      trial: 'Período de avaliação',
      active: 'Em dia',
      restricted: 'Pagamento pendente',
      cancelled: 'Cancelada',
    },
    billingFirstPayment: (feeCents: number, installments: number) =>
      `Falta o primeiro pagamento. Taxa de implantação de ${formatCents(feeCents)} em ${String(installments)}x sem juros, com as primeiras mensalidades`,
    notifications: 'Avisos',
    notificationsHint: 'Resumo da semana e agenda de amanhã',
    referral: 'Indique e ganhe',
    referralHint: 'Seu link para indicar outros profissionais',
    notificationsIntro: 'O que chega para você. A tela clara ou escura fica em Mais › Aparência.',
  },
  [Locale.enUS]: {},
});
