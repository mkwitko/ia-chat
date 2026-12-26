import {
  CLINICA_INCLUDED_PROFESSIONALS,
  EXTRA_PROFESSIONAL,
  PLANS,
  PlanId,
  SETUP_FEE,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  SETUP_GUARANTEE_BUSINESS_DAYS,
  TRIAL_CONVERSATION_CAP,
  TRIAL_DAYS,
} from '@app/core';
import { formatBrl, formatBrlShort, formatCount } from './money.ts';
import { FEATURED_PLAN, PLAN_NAMES, PLAN_ORDER } from './plans-view.ts';

// The offer as the landing and /precos show it (founder/landing-copy.md, section 9, with the
// owner's decisions of 30/11/2026). Prices, franchises and the setup fee come from plans.ts; only
// words live here.

export interface PlanItem {
  label: string;
  /** Not shipped yet: shown with the "Em breve" pill. */
  soon?: boolean;
}

interface PlanCopy {
  audience: string;
  /** One line for the compact summary on the landing. */
  tagline: string;
  includes: readonly PlanItem[];
}

const COPY = {
  [PlanId.essencial]: {
    audience: 'Para quem perde cliente por demorar a responder',
    tagline: 'Responde a qualquer hora, marca no Google Agenda e lembra.',
    includes: [
      { label: 'Responde a qualquer hora' },
      { label: 'Entende áudio' },
      { label: 'Google Agenda: marca, remarca e cancela' },
      { label: 'Lembretes do horário' },
      { label: 'Resumo do dia' },
      { label: 'Chama você quando precisa' },
      { label: 'Aprovar antes de enviar' },
      { label: 'Simulador' },
      { label: 'Resultados do mês' },
    ],
  },
  [PlanId.agenda]: {
    audience: 'Para quem vive de hora marcada e sofre com faltas',
    tagline: 'Cuida da lista de espera e dos pacotes e avisa quem pode faltar.',
    includes: [
      { label: 'Lista de espera' },
      { label: 'Saldo de pacotes' },
      { label: 'Descontos' },
      { label: 'Cadastro do cliente novo' },
      { label: 'Botões de confirmar e remarcar no lembrete' },
      { label: 'Lembrete extra para quem pode faltar' },
    ],
  },
  [PlanId.pro]: {
    audience: 'Para quem quer trazer de volta quem sumiu',
    tagline: 'Mensagens automáticas, CRM e leitura de documentos.',
    includes: [
      { label: 'Aviso de retorno e reativação de quem sumiu' },
      { label: 'Pedido de avaliação e retorno de quem faltou' },
      { label: 'Retorno aos contatos que não fecharam' },
      { label: 'CRM' },
      { label: 'Relatório de qualidade' },
      { label: 'Quantas consultas ele marcou fora do seu horário' },
      { label: 'Leitura de documentos' },
      { label: 'Resumo de pedido de exame' },
    ],
  },
  [PlanId.clinica]: {
    audience: 'Para equipe com 2 ou mais profissionais',
    tagline: 'Para equipe: uma agenda por profissional.',
    includes: [
      { label: 'Uma agenda por profissional' },
      { label: 'Caixa de entrada compartilhada' },
      { label: 'Relatório por profissional' },
    ],
  },
} as const satisfies Record<PlanId, PlanCopy>;

export interface PlanOffer extends PlanCopy {
  id: PlanId;
  name: string;
  price: string;
  conversations: string;
  /** Price of each conversation past the franchise, "R$ 0,40". */
  overage: string;
  professionals: string;
  featured: boolean;
  /** "Tudo do Essencial e do Consultório, mais:": names every cheaper plan, so no card sends the reader
   * to another one to find out what it includes. */
  recap: string | undefined;
}

const extra = formatBrlShort(EXTRA_PROFESSIONAL.monthlyCents);

function conversations(id: PlanId): string {
  return formatCount(PLANS[id].franchise);
}

function professionals(id: PlanId): string {
  if (id !== PlanId.clinica) return '1 profissional';
  const more = formatCount(EXTRA_PROFESSIONAL.franchise);
  return `${String(CLINICA_INCLUDED_PROFESSIONALS)} profissionais. Cada extra: +${extra}/mês e +${more} conversas.`;
}

const LIST = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

function recap(index: number): string | undefined {
  if (index === 0) return undefined;
  const before = PLAN_ORDER.slice(0, index).map((id) => `do ${PLAN_NAMES[id]}`);
  return `Tudo ${LIST.format(before)}, mais:`;
}

export function planOffers(): PlanOffer[] {
  return PLAN_ORDER.map((id, index) => ({
    id,
    name: PLAN_NAMES[id],
    price: formatBrlShort(PLANS[id].monthlyCents),
    conversations: conversations(id),
    overage: formatBrl(PLANS[id].overageCents),
    professionals: professionals(id),
    featured: id === FEATURED_PLAN,
    recap: recap(index),
    ...COPY[id],
  }));
}

export interface SetupTerms {
  fee: string;
  installment: string;
  installments: string;
  guaranteeDays: string;
  /** H-266: the free days and the conversations they include. */
  trialDays: string;
  trialConversations: string;
  /** "R$ 0,40" (Essencial and Consultório) and "R$ 0,35" (Pro and Clínica). */
  overageLow: string;
  overageHigh: string;
}

export function setupTerms(): SetupTerms {
  return {
    fee: formatBrlShort(SETUP_FEE),
    installment: formatBrl(SETUP_FEE_INSTALLMENT),
    installments: String(SETUP_FEE_INSTALLMENTS),
    guaranteeDays: String(SETUP_GUARANTEE_BUSINESS_DAYS),
    trialDays: String(TRIAL_DAYS),
    trialConversations: String(TRIAL_CONVERSATION_CAP),
    overageLow: formatBrl(PLANS[PlanId.essencial].overageCents),
    overageHigh: formatBrl(PLANS[PlanId.pro].overageCents),
  };
}
