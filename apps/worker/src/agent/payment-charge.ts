import { PAYMENT_LINK_INSTRUCTION, PAYMENT_LINK_KEY } from '@app/ai';
import { decryptToken, MS_PER_DAY } from '@app/core';
import { recordCharge } from '@app/db';
import type { PaymentLinkConfig } from './payment-link-tool.ts';
import type { ToolContext } from './tools.ts';
import { TURN_CHANGED, writeInTurn } from './turn-guard.ts';

// H-210 (E): the charge the assistant makes for an upcoming appointment, at the catalog price.

export interface Chargeable {
  id: string;
  service: { name: string; priceCents: number };
  patientCharges: { status: string }[];
}

const DUE_DAYS = 3;
const DESCRIPTION = 'Atendimento';
const CALENDAR_LOCALE = 'en-CA';
const DATE_LENGTH = 'yyyy-mm-dd'.length;
export const SITUATION = { pending: 'pendente', paid: 'paga', overdue: 'vencida' } as const;
const NOT_SENT =
  'Não há link de pagamento para mandar agora. Diga que o profissional envia o pagamento por aqui e não escreva link, valor nem vencimento.';

interface Shown {
  url: string;
  cents: number;
  dueDate: Date;
}

const brDate = (day: Date) =>
  day.toISOString().slice(0, DATE_LENGTH).split('-').reverse().join('/');

export const linkResult = ({ url, cents, dueDate }: Shown) => ({
  [PAYMENT_LINK_KEY]: url,
  valor_centavos: cents,
  vencimento: brDate(dueDate),
  situacao: SITUATION.pending,
  instrucao: PAYMENT_LINK_INSTRUCTION,
});

export const notSent = (situation?: string) => ({
  sem_link: true,
  ...(situation ? { situacao: situation } : {}),
  instrucao: NOT_SENT,
});

/** yyyy-mm-dd of the instant, on the clinic's calendar. */
export function dayIn(timezone: string, at: Date): string {
  return new Intl.DateTimeFormat(CALENDAR_LOCALE, { timeZone: timezone }).format(at);
}

/**
 * Creates the Asaas charge for the appointment and records it. The Asaas call comes first (the id
 * is needed to record); if the turn went stale meanwhile the charge is cancelled there again.
 * ponytail: two parallel calls in one turn could both create a charge; the panel lists both and
 * the professional can cancel one. A guard per contact would need a lock; add it if it ever happens.
 */
export async function chargeForAppointment(
  context: ToolContext,
  config: PaymentLinkConfig,
  { appointment, customerId }: { appointment: Chargeable; customerId: string },
) {
  const { tenantId, contactId, now, timezone } = context;
  const cents = appointment.service.priceCents;
  if (cents <= 0) return notSent();
  const dueDate = dayIn(timezone, new Date(now.getTime() + DUE_DAYS * MS_PER_DAY));
  const description = `${DESCRIPTION}: ${appointment.service.name}`;
  const key = decryptToken(config.apiKeyEnc, config.tokenKey);
  const created = await config.client
    .createCharge(key, { customerId, cents, description, dueDate, reference: contactId })
    .catch(() => null);
  if (!created) return notSent();
  const recorded = await writeInTurn(context, (tx) =>
    recordCharge(tx, {
      tenantId,
      contactId,
      appointmentId: appointment.id,
      asaasPaymentId: created.id,
      amountCents: cents,
      description,
      dueDate,
      invoiceUrl: created.invoiceUrl,
      createdBy: null,
    }),
  );
  if (!recorded) {
    await config.client.cancelCharge(key, created.id).catch(() => undefined);
    return TURN_CHANGED;
  }
  context.effects.paymentLink = created.invoiceUrl;
  return linkResult({ url: created.invoiceUrl, cents, dueDate: new Date(dueDate) });
}
