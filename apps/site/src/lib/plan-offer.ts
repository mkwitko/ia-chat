import {
  CLINICA_INCLUDED_PROFESSIONALS,
  EXTRA_PROFESSIONAL,
  PLANS,
  PlanId,
  SETUP_FEE,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  SETUP_GUARANTEE_BUSINESS_DAYS,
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
  /** "Inclui tudo do X: a, b, c": the plan card reads on its own on a phone. */
  recap?: string;
  includes: readonly PlanItem[];
}

const COPY = {
  [PlanId.essencial]: {
    audience: 'Quem quer só responder',
    tagline: 'Responde a qualquer hora e chama você.',
    includes: [
      { label: 'Responde a qualquer hora' },
      { label: 'Entende áudio' },
      { label: 'Chama você' },
      { label: 'Aprovar antes de enviar' },
      { label: 'Simulador' },
      { label: 'Resultados do mês' },
    ],
  },
  [PlanId.agenda]: {
    audience: 'Quem trabalha com hora marcada',
    tagline: 'Marca no Google Agenda, lembra e pede o sinal.',
    recap:
      'Inclui tudo do Essencial: responde a qualquer hora, entende áudio, aprovar antes de enviar.',
    includes: [
      { label: 'Google Agenda' },
      { label: 'Lembretes' },
      { label: 'Sinal por Pix' },
      { label: 'Leitura do comprovante' },
    ],
  },
  [PlanId.pro]: {
    audience: 'Quem quer automatizar mais',
    tagline: 'Lista de espera, pacotes e leitura de documentos.',
    recap: 'Inclui tudo do Agenda: Google Agenda, lembretes, sinal por Pix.',
    includes: [
      { label: 'Lista de espera' },
      { label: 'Saldo de pacotes' },
      { label: 'Consultas marcadas fora do horário, somadas' },
      { label: 'Leitura de documentos' },
      { label: 'Resumo de pedido de exame' },
      { label: 'Confirmação automática do sinal', soon: true },
    ],
  },
  [PlanId.clinica]: {
    audience: 'Equipe com 2 ou mais profissionais',
    tagline: 'Para equipe: uma agenda por profissional.',
    recap: 'Inclui tudo do Pro: lista de espera, saldo de pacotes, leitura de documentos.',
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
  professionals: string;
  featured: boolean;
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

export function planOffers(): PlanOffer[] {
  return PLAN_ORDER.map((id) => ({
    id,
    name: PLAN_NAMES[id],
    price: formatBrlShort(PLANS[id].monthlyCents),
    conversations: conversations(id),
    professionals: professionals(id),
    featured: id === FEATURED_PLAN,
    ...COPY[id],
  }));
}

export interface SetupTerms {
  fee: string;
  installment: string;
  installments: string;
  guaranteeDays: string;
  /** "R$ 0,40" (Essencial and Agenda) and "R$ 0,35" (Pro and Clínica). */
  overageLow: string;
  overageHigh: string;
}

export function setupTerms(): SetupTerms {
  return {
    fee: formatBrlShort(SETUP_FEE),
    installment: formatBrl(SETUP_FEE_INSTALLMENT),
    installments: String(SETUP_FEE_INSTALLMENTS),
    guaranteeDays: String(SETUP_GUARANTEE_BUSINESS_DAYS),
    overageLow: formatBrl(PLANS[PlanId.essencial].overageCents),
    overageHigh: formatBrl(PLANS[PlanId.pro].overageCents),
  };
}
