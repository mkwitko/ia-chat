import * as z from 'zod';
import { TEMPLATE_LANGUAGE, type MessageTemplate } from '../reminders/templates.ts';
import { REACTIVATION_GREETING_FALLBACK } from './reactivation.ts';

// H-104 (spec 03, "Alerta de retorno"): N days after the last attended appointment of a service,
// one friendly invitation to book again. Marketing: same consent rules as reactivation (H-57).

export const RETURN_MIN_DAYS = 7;
export const RETURN_MAX_DAYS = 365;
/** An attendance more than this many days past its due date never triggers (turning it on does not reach back). */
export const RETURN_LOOKBACK_DAYS = 30;

/** Empty (null) = off for that service. */
export const returnAfterDaysSchema = z.int().min(RETURN_MIN_DAYS).max(RETURN_MAX_DAYS).nullable();

/** The MARKETING template to register at Meta. {{1}} first name, {{2}} service, {{3}} business. */
export const ReturnAlertTemplate = {
  name: 'alerta_retorno',
  language: TEMPLATE_LANGUAGE,
  body: 'Olá, {{1}}! Já faz um tempo desde o seu último atendimento de {{2}} no {{3}}. Que tal deixar o próximo combinado? É só responder esta mensagem. Para não receber mais avisos como este, responda PARAR.',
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
