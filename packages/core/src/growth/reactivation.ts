import { MARKETING_MILLI_CENTS, MILLI_CENTS_PER_CENT } from '../meta/pricing.ts';
import { TEMPLATE_LANGUAGE, type MessageTemplate } from '../reminders/templates.ts';

// H-57 (spec 03, "Templates e mensagens ativas"): reactivation is MARKETING. It goes out only to
// clients with a recorded marketing opt-in, one template each, after the owner reviewed the list.

export const REACTIVATION_DEFAULT_DAYS = 90;
export const REACTIVATION_MIN_DAYS = 30;
export const REACTIVATION_MAX_DAYS = 730;
/** A client who got one is not offered again for this long (H-57). */
export const REACTIVATION_COOLDOWN_DAYS = 180;
/** One review screen, one send: the list is cut here, oldest visit first. */
export const REACTIVATION_LIST_LIMIT = 200;

/** Fills {{1}} when the contact has no name: "Olá, tudo bem!". */
export const REACTIVATION_GREETING_FALLBACK = 'tudo bem';

/** The MARKETING template to register at Meta (spec 03). {{1}} first name, {{2}} business name. */
export const ReactivationTemplate = {
  name: 'reativacao_cliente',
  language: TEMPLATE_LANGUAGE,
  body: 'Olá, {{1}}! Aqui é do {{2}}. Faz um tempo que não nos vemos. Se quiser voltar a agendar, é só responder esta mensagem. Para não receber mais avisos como este, responda PARAR.',
} as const satisfies MessageTemplate;

export function reactivationParams(input: {
  contactName: string | null;
  businessName: string;
}): [string, string] {
  const first = input.contactName?.trim().split(/\s+/)[0] ?? '';
  return [first.length > 0 ? first : REACTIVATION_GREETING_FALLBACK, input.businessName];
}

/** Estimated Meta cost of `count` marketing messages, in integer cents (rounded up). */
export function reactivationCostCents(count: number): number {
  return Math.ceil((count * MARKETING_MILLI_CENTS) / MILLI_CENTS_PER_CENT);
}
