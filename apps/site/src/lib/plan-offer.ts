import { CLINICA_INCLUDED_PROFESSIONALS, EXTRA_PROFESSIONAL, PLANS, PlanId } from '@app/core';
import { formatBrl, formatBrlShort, formatCount } from './money.ts';
import { FEATURED_PLAN, PLAN_NAMES, PLAN_ORDER } from './plans-view.ts';

// The offer as the landing and /precos show it (founder/landing-copy.md, section 9, with the
// owner's decisions of 30/11/2026). Prices and franchises come from PLANS; only words live here.

/**
 * One-time setup fee and its installments (owner, 30/11/2026).
 * TODO: read SETUP_FEE from packages/core/src/plans.ts once billing exports it, so the price has
 * one source.
 */
export const SETUP_FEE_CENTS = 49_700;
export const SETUP_INSTALLMENTS = 2;
/** Business days after payment until the assistant answers, or the setup fee is refunded. */
export const SETUP_GUARANTEE_DAYS = 7;

export interface PlanItem {
  label: string;
  /** Not shipped yet: shown with the "Em breve" pill. */
  soon?: boolean;
}

interface PlanCopy {
  audience: string;
  includes: readonly PlanItem[];
}

const COPY = {
  [PlanId.essencial]: {
    audience: 'Quem quer só responder',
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
    includes: [
      { label: 'Tudo do Essencial' },
      { label: 'Google Agenda' },
      { label: 'Lembretes' },
      { label: 'Sinal por Pix' },
      { label: 'Leitura do comprovante', soon: true },
    ],
  },
  [PlanId.pro]: {
    audience: 'Quem quer automatizar mais',
    includes: [
      { label: 'Tudo do Agenda' },
      { label: 'Lista de espera' },
      { label: 'Saldo de pacotes' },
      { label: 'Dinheiro recuperado' },
      { label: 'Leitura de documentos', soon: true },
      { label: 'Resumo de pedido de exame', soon: true },
    ],
  },
  [PlanId.clinica]: {
    audience: 'Equipe com 2 ou mais profissionais',
    includes: [{ label: 'Tudo do Pro' }, { label: 'Uma agenda por profissional' }],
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
  const base = formatCount(PLANS[id].franchise);
  if (id !== PlanId.clinica) return base;
  return `${base} + ${formatCount(EXTRA_PROFESSIONAL.franchise)} por profissional extra`;
}

function professionals(id: PlanId): string {
  if (id !== PlanId.clinica) return '1 profissional';
  return `${String(CLINICA_INCLUDED_PROFESSIONALS)} incluídos · +${extra}/mês cada`;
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
    fee: formatBrlShort(SETUP_FEE_CENTS),
    installment: formatBrl(SETUP_FEE_CENTS / SETUP_INSTALLMENTS),
    installments: String(SETUP_INSTALLMENTS),
    guaranteeDays: String(SETUP_GUARANTEE_DAYS),
    overageLow: formatBrl(PLANS[PlanId.essencial].overageCents),
    overageHigh: formatBrl(PLANS[PlanId.pro].overageCents),
  };
}
