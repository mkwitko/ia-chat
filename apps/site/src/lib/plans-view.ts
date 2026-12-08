import { PlanId } from '@app/core';

// Presentation of PLANS (the single source of prices and franchises, RF-72). Only labels live here.

export const PLAN_ORDER = [PlanId.essencial, PlanId.agenda, PlanId.pro, PlanId.clinica] as const;

export const PLAN_NAMES = {
  [PlanId.essencial]: 'Essencial',
  [PlanId.agenda]: 'Consultório',
  [PlanId.pro]: 'Pro',
  [PlanId.clinica]: 'Clínica',
} as const satisfies Record<PlanId, string>;

/** Plan highlighted as "Recomendado" and used in the calculator comparison. */
export const FEATURED_PLAN = PlanId.agenda;
