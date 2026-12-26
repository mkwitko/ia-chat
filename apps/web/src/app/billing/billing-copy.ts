import { Locale, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

// Panel copy in pt-BR (spec 05, "Assinatura do SaaS"; spec 10).

export const PLAN_LABEL: Record<string, string> = {
  essencial: 'Essencial',
  agenda: 'Consultório',
  pro: 'Pro',
  clinica: 'Clínica',
};

const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });

// "R$ 197,00" reads as "R$ 197" on the plan cards.
const NO_CENTS = /,00$/;

export const BillingCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Assinatura',
    intro: 'Seu plano, as faturas e a troca de plano.',
    off: 'A cobrança ainda não está disponível nesta conta. Fale com a gente pela Ajuda.',
    offHelp: 'Falar com a Ajuda',
    complimentary: (plan: string) => `Plano ${plan} ativo`,
    complimentaryHint: 'Conta cortesia: não há cobrança nem fatura. Tudo do plano está liberado.',
    loadFailed: 'Não conseguimos carregar a assinatura. Confira a conexão e tente de novo.',
    status: {
      setup:
        'Falta o pagamento do primeiro mês. O assistente começa a atender assim que ele for confirmado.',
      trial: 'Teste grátis em andamento. Escolha o plano para o assistente seguir depois dele.',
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
    setupFee: (fee: { total: number; count: number }) =>
      `Taxa de implantação: ${formatCents(fee.total)}, uma vez só, em ${String(fee.count)} parcelas sem juros. Com ela, nossa equipe configura o assistente com você.`,
    setupToday: (each: number) => `Hoje: ${formatCents(each)} (1ª parcela)`,
    trialFirst: (days: number) =>
      `Você tem ${String(days)} dias grátis. Ligue o assistente em Meu consultório e escolha o plano depois: nada é cobrado antes disso.`,
    trialUntil: (iso: string) => `Teste grátis até ${dayOf(iso)}`,
    trialBody: (iso: string) =>
      `Escolha o plano para o assistente continuar depois. Nada é cobrado antes de ${dayOf(iso)}.`,
    trialOver: 'Seu teste grátis terminou',
    trialOverBody: 'O assistente parou de responder. Escolha o plano para ele voltar.',
    afterTrial: (each: number, iso: string) =>
      `Em ${dayOf(iso)}: ${formatCents(each)} (1ª parcela) e a primeira mensalidade`,
    afterTrialNow: (each: number) =>
      `Agora: ${formatCents(each)} (1ª parcela) e a primeira mensalidade`,
    afterTrialNext: (each: number) =>
      `Um mês depois: ${formatCents(each)} (2ª parcela) e a mensalidade`,
    firstBoth: (installment: number) =>
      `Primeira cobrança: ${formatCents(installment)} (1ª parcela da implantação) e a mensalidade.`,
    setupNextMonth: (each: number) => `No mês que vem: ${formatCents(each)} (2ª parcela)`,
    setupMonthly: 'A mensalidade só começa quando você ligar o assistente.',
    guarantee: (days: number) =>
      `Garantia: se o assistente não estiver atendendo em ${String(days)} dias úteis depois do pagamento, por motivo nosso, devolvemos a taxa.`,
    firstCharge: (installment: number) =>
      `Ao escolher: ${formatCents(installment)} (1ª parcela da implantação). A mensalidade começa quando você ligar o assistente.`,
    firstChargeOpen:
      'Para trocar de plano antes de pagar o primeiro mês, cancele e escolha de novo.',
    awaitingNote:
      'Plano escolhido. A mensalidade começa quando você ligar o assistente em Meu consultório; até lá, pode trocar de plano sem custo.',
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
    subscribed:
      'Assinatura criada. A fatura do primeiro mês chega por e-mail e fica aqui para pagar.',
    contracted:
      'Plano escolhido. A 1ª parcela da taxa de implantação chega por e-mail e fica aqui para pagar.',
    planChanged: 'Plano trocado.',
    cancelled: 'Assinatura cancelada.',
    failed: 'Não conseguimos concluir agora. Tente de novo em instantes.',
    forbidden: 'Só o dono da conta mexe na assinatura.',
    awaitingTitle: 'Falta pagar o primeiro mês para o assistente começar a atender',
    awaitingOpen: 'Assim que o pagamento do primeiro mês for confirmado, o assistente liga.',
    chooseTitle: 'Escolha o plano para começar',
    awaitingChoose: (cents: number) =>
      `Ao escolher, você paga a 1ª parcela da taxa de implantação (${formatCents(cents)}) e nossa equipe configura o assistente com você. A mensalidade começa quando ele for ligado.`,
    choosePlanAction: 'Escolher o plano',
    awaitingLine: 'Assistente liga após o pagamento do primeiro mês',
  },
  [Locale.enUS]: {},
});
