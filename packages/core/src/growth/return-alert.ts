import * as z from 'zod';
import { TEMPLATE_LANGUAGE, type MessageTemplate } from '../reminders/templates.ts';
import { REACTIVATION_GREETING_FALLBACK } from './reactivation.ts';

// H-104 (spec 03, "Alerta de retorno"): N days after the last attended appointment of a service,
// one friendly reminder to book again. A UTILITY service reminder (owner decision, 07/12/2026):
// it needs no marketing opt-in, only the absence of an opt-out.

export const RETURN_MIN_DAYS = 7;
export const RETURN_MAX_DAYS = 365;
export const RETURN_DEFAULT_DAYS = 30;
/** An attendance more than this many days past its due date never triggers (turning it on does not reach back). */
export const RETURN_LOOKBACK_DAYS = 30;

/** One interval for the whole business (owner, 19/12/2026); on/off is the feature return_alert. */
export const returnAfterDaysSchema = z.int().min(RETURN_MIN_DAYS).max(RETURN_MAX_DAYS);

/** The UTILITY template, created at signup. {{1}} first name, {{2}} service, {{3}} business. */
export const ReturnAlertTemplate = {
  name: 'alerta_retorno',
  language: TEMPLATE_LANGUAGE,
  body: 'Olá, {{1}}! Já faz um tempo desde o seu último atendimento de {{2}} no {{3}}. Que tal deixar o próximo combinado? É só responder esta mensagem. Para não receber mais avisos como este, responda PARAR.',
  example: ['Joana', 'Sessão de quiropraxia', 'Consultório Exemplo'],
} as const satisfies MessageTemplate;

export function returnAlertParams(input: {
  contactName: string | null;
  serviceName: string;
  businessName: string;
}): [string, string, string] {
  const first = input.contactName?.trim().split(/\s+/)[0] ?? '';
  const name = first.length > 0 ? first : REACTIVATION_GREETING_FALLBACK;
  return [name, input.serviceName, input.businessName];
}
