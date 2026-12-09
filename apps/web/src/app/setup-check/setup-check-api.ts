import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Route } from '@/routes';

// Mirrors GET /api/setup/check (H-128, packages/core setup-check); the web does not import
// packages. The server writes the text; the web only picks the screen that fixes it.

export const Severity = { blocker: 'blocker', warning: 'warning' } as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

export const FixTarget = {
  whatsapp: 'whatsapp',
  hours: 'hours',
  services: 'services',
  professionalServices: 'professional_services',
  payments: 'payments',
  knowledge: 'knowledge',
  pix: 'pix',
  calendar: 'calendar',
} as const;
export type FixTarget = (typeof FixTarget)[keyof typeof FixTarget];

/** Blockers the Início setup path already lists as its own steps. */
export const SETUP_PATH_CODES: ReadonlySet<string> = new Set([
  'whatsapp_missing',
  'hours_missing',
  'no_visible_service',
]);

export interface SetupIssue {
  code: string;
  severity: Severity;
  text: string;
  fix: FixTarget;
}

export interface SetupCheck {
  blocked: boolean;
  issues: SetupIssue[];
}

export const FIX_ROUTE: Record<FixTarget, string> = {
  [FixTarget.whatsapp]: Route.clinicWhatsapp,
  [FixTarget.hours]: Route.clinicHours,
  [FixTarget.services]: Route.clinicServices,
  [FixTarget.professionalServices]: Route.clinicProServices,
  [FixTarget.payments]: Route.clinicPayments,
  [FixTarget.knowledge]: Route.knowledge,
  [FixTarget.pix]: Route.depositSettings,
  [FixTarget.calendar]: Route.clinicCalendar,
};

const PATH = '/api/setup/check';

export const useSetupCheck = () =>
  useQuery({ queryKey: [PATH], queryFn: () => api<SetupCheck>(PATH) });
