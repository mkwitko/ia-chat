import {
  EXTRA_PROFESSIONAL,
  PLANS,
  PlanId,
  SETUP_FEE,
  SETUP_FEE_INSTALLMENT,
  SETUP_FEE_INSTALLMENTS,
  SETUP_GUARANTEE_BUSINESS_DAYS,
} from '@app/core';
import { formatBrl, formatCount } from './money.ts';

// Presentation of PLANS (the single source of prices and franchises, RF-72). Only labels live here.

export const PLAN_ORDER = [PlanId.essencial, PlanId.agenda, PlanId.pro, PlanId.clinica] as const;

export const PLAN_NAMES = {
  [PlanId.essencial]: 'Essencial',
  [PlanId.agenda]: 'Agenda',
  [PlanId.pro]: 'Pro',
  [PlanId.clinica]: 'Clínica',
} as const satisfies Record<PlanId, string>;

/**
 * Setup fee and its terms (owner decision, 30/11/2026: fee in installments, no free trial),
 * from plans.ts. The landing and /precos read these; never type the values in a page.
 */
export const SETUP_FEE_TEXT = {
  fee: `Implantação de ${formatBrl(SETUP_FEE)}, uma vez só`,
  installments: `em ${String(SETUP_FEE_INSTALLMENTS)}x sem juros de ${formatBrl(SETUP_FEE_INSTALLMENT)}`,
  guarantee: `Se o assistente não estiver atendendo em ${String(SETUP_GUARANTEE_BUSINESS_DAYS)} dias úteis depois do pagamento, devolvemos a implantação`,
} as const;

/** The short conditions shown next to the call to action. */
export const ENTRY_TERMS = [
  `implantação ${formatBrl(SETUP_FEE)} ${SETUP_FEE_TEXT.installments}`,
  'garantia da implantação',
  'sem fidelidade',
] as const;

/** Plan highlighted in the table and used in the calculator comparison. */
export const FEATURED_PLAN = PlanId.agenda;

/** Clínica adds franchise per professional beyond the included ones (spec 01). */
const CLINICA_FRANCHISE_NOTE = ` + ${formatCount(EXTRA_PROFESSIONAL.franchise)} por profissional extra`;

export interface FeatureRow {
  label: string;
  /** First plan that includes it. */
  from: PlanId;
  /** Not built yet: shown as "em breve". */
  soon?: boolean;
}

export const FEATURE_ROWS: readonly FeatureRow[] = [
  { label: 'Atendimento no seu tom, áudio, preço e endereço', from: PlanId.essencial },
  { label: 'Painel de conversas e passagem para você', from: PlanId.essencial },
  { label: 'Agenda Google: marcar, remarcar, cancelar', from: PlanId.agenda },
  { label: 'Confirmação e lembrete de consulta', from: PlanId.agenda },
  { label: 'Sinal por Pix com a sua chave', from: PlanId.agenda },
  { label: 'Leitura do comprovante de Pix', from: PlanId.agenda, soon: true },
  { label: 'Lista de espera, saldo de pacotes, dinheiro recuperado', from: PlanId.pro },
  {
    label: 'Leitura de documento ou carteirinha, relatório de qualidade',
    from: PlanId.pro,
    soon: true,
  },
  { label: 'Vários profissionais, equipe e permissões', from: PlanId.clinica },
  { label: 'Salas, equipamentos e relatórios por profissional', from: PlanId.clinica, soon: true },
];

export function includes(plan: PlanId, row: FeatureRow): boolean {
  return PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(row.from);
}

export interface PlanColumn {
  id: PlanId;
  name: string;
  price: string;
  franchise: string;
  overage: string;
}

export function planColumns(): PlanColumn[] {
  return PLAN_ORDER.map((id) => {
    const terms = PLANS[id];
    const note = id === PlanId.clinica ? CLINICA_FRANCHISE_NOTE : '';
    return {
      id,
      name: PLAN_NAMES[id],
      price: formatBrl(terms.monthlyCents),
      franchise: formatCount(terms.franchise) + note,
      overage: formatBrl(terms.overageCents),
    };
  });
}
