import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

// Panel copy in pt-BR (spec 05, "Assinatura do SaaS"; spec 10).

export const PLAN_LABEL: Record<string, string> = {
  essencial: 'Essencial',
  agenda: 'Agenda',
  pro: 'Pro',
  clinica: 'Clínica',
};

// "R$ 197,00" reads as "R$ 197" on the plan cards.
const NO_CENTS = /,00$/;

export const BillingCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Assinatura',
    intro: 'Seu plano, as faturas e a troca de plano.',
    off: 'A cobrança ainda não está disponível nesta conta. Fale com o suporte.',
    loadFailed: 'Não conseguimos carregar a assinatura. Confira a conexão e tente de novo.',
    status: {
      setup:
        'Falta o primeiro pagamento. O assistente começa a atender assim que ele for confirmado.',
      trial: 'Período de avaliação em andamento. Assine para o assistente seguir depois dele.',
      active: 'Assinatura ativa.',
      restricted:
        'O assistente está em modo restrito: ele só avisa o paciente que você responde em breve.',
      cancelled: 'Assinatura cancelada. O assistente não atende mais.',
    },
    overdue: 'Há uma fatura vencida. Pague para o assistente voltar ao normal.',
    payInvoice: 'Pagar a fatura',
    choosePlan: 'Escolha o plano',
    planLine: (franchise: number, overageCents: number) =>
      `${franchise.toLocaleString(locale)} conversas por mês, e ${formatCents(overageCents)} por conversa a mais`,
    price: (cents: number) => `${formatCents(cents)} por mês`,
    priceShort: (cents: number) => formatCents(cents).replace(NO_CENTS, ''),
    perMonth: '/mês',
    overage: (cents: number) => `${formatCents(cents)} por conversa a mais`,
    conversations: (franchise: number) => `${franchise.toLocaleString(locale)} conversas por mês`,
    included: 'Incluído:',
    notIncluded: 'Não incluído:',
    setupFee: (fee: { total: number; count: number; each: number }) =>
      `Taxa de implantação: ${formatCents(fee.total)}, uma vez só, em ${String(fee.count)} parcelas sem juros de ${formatCents(fee.each)}: a 1ª com o primeiro mês e a 2ª com o segundo.`,
    guarantee: (days: number) =>
      `Garantia: se o assistente não estiver atendendo em ${String(days)} dias úteis depois do pagamento, por motivo nosso, devolvemos a taxa.`,
    firstCharge: ({
      monthly,
      installment,
      months,
    }: {
      monthly: number;
      installment: number;
      months: number;
    }) =>
      `Nos ${String(months)} primeiros meses: ${formatCents(monthly + installment)} (mensalidade + ${formatCents(installment)} da implantação). Depois, ${formatCents(monthly)} por mês.`,
    firstChargeOpen: 'Para trocar de plano antes do primeiro pagamento, cancele e assine de novo.',
    current: 'Plano atual',
    subscribe: 'Assinar este plano',
    change: 'Trocar para este plano',
    changeNote: 'O novo valor vale a partir da próxima fatura; as conversas do plano mudam já.',
    documentLabel: 'CPF ou CNPJ',
    documentHint: 'Usado só para emitir a cobrança.',
    documentSave: 'Salvar documento',
    documentSaved: 'Documento salvo.',
    documentTaken: 'Esse documento já tem uma conta.',
    documentInvalid: 'Confira o CPF ou CNPJ.',
    cancel: 'Cancelar assinatura',
    cancelConfirm:
      'Cancelar? Não há novas cobranças. O assistente atende até o fim do período já pago; depois para, e os dados ficam guardados por 30 dias.',
    endsAt: (iso: string) =>
      `Assinatura cancelada. O assistente atende até ${new Date(iso).toLocaleDateString(locale, { timeZone: 'UTC' })}.`,
    cancelYes: 'Sim, cancelar',
    cancelNo: 'Voltar',
    subscribed: 'Assinatura criada. A primeira fatura chega por e-mail e fica aqui para pagar.',
    planChanged: 'Plano trocado.',
    cancelled: 'Assinatura cancelada.',
    failed: 'Não conseguimos concluir agora. Tente de novo em instantes.',
    forbidden: 'Só o dono da conta mexe na assinatura.',
    awaitingTitle: 'Falta o primeiro pagamento para o assistente começar a atender',
    awaitingOpen:
      'A fatura soma a 1ª parcela da taxa de implantação e o primeiro mês. Paga, o assistente liga.',
    awaitingChoose: (cents: number) =>
      `Escolha o plano. A primeira cobrança soma a 1ª parcela da taxa de implantação (${formatCents(cents)}) e o primeiro mês.`,
    choosePlanAction: 'Escolher o plano',
    awaitingLine: 'Assistente liga após o primeiro pagamento',
  },
  [Locale.enUS]: {},
});
