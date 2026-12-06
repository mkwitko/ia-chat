import { AppointmentStatus, latestOffers, PaymentStatus, WaitlistStatus, type Tx } from '@app/db';
import { whenLabel, windowLabel } from './proposal.ts';

// Spec 04, "Contexto do prompt": what the agenda says now, read from the appointments and
// payments tables (the only source of truth). A write that committed while its reply was
// discarded (turn changed, draft discarded) still shows here, so the next turn knows it.

const LIVE: AppointmentStatus[] = [AppointmentStatus.scheduled, AppointmentStatus.confirmed];

const STATUS: Record<AppointmentStatus, string> = {
  [AppointmentStatus.scheduled]: 'agendado',
  [AppointmentStatus.confirmed]: 'presença confirmada',
  [AppointmentStatus.cancelled]: 'cancelado',
  [AppointmentStatus.completed]: 'atendido',
  [AppointmentStatus.no_show]: 'faltou',
};

/** H-52: the deposit as the payments table has it; never an amount the reply could misquote. */
const DEPOSIT_WAITING = 'sinal pendente';
const DEPOSIT: Partial<Record<PaymentStatus, string>> = {
  [PaymentStatus.pending]: DEPOSIT_WAITING,
  [PaymentStatus.held]: DEPOSIT_WAITING,
  [PaymentStatus.paid]: 'sinal pago',
};

const DONE_PREFIX = 'Agendamento feito nesta conversa: ';
const MOVED_PREFIX = 'Remarcação feita nesta conversa: ';
const CANCELLED_PREFIX = 'Cancelamento feito nesta conversa: ';
const WAITLIST_PREFIX = 'Entrada na lista de espera feita nesta conversa (continua valendo): ';
const LAST_INSTANT_MS = 1;
const ID_LABEL = ' — agendamento: ';
const INCLUDE = { service: true, payments: true } as const;

interface Row {
  id: string;
  startsAt: Date;
  status: AppointmentStatus;
  rescheduledFromId: string | null;
  service: { name: string };
  payments: { status: PaymentStatus }[];
}

export interface CommittedScope {
  conversationId: string;
  contactId: string;
  /** Older actions are in the summary already; null: since the conversation began. */
  since: Date | null;
  now: Date;
  timezone: string;
}

export async function loadCommitted(tx: Tx, scope: CommittedScope) {
  const include = INCLUDE;
  const upcoming = await tx.appointment.findMany({
    where: { contactId: scope.contactId, status: { in: LIVE }, startsAt: { gte: scope.now } },
    include,
    orderBy: { startsAt: 'asc' },
  });
  // Assistant writes carry the conversation id first in their idempotency key (turn-guard.ts).
  const mine = await tx.appointment.findMany({
    where: {
      contactId: scope.contactId,
      idempotencyKey: { startsWith: `${scope.conversationId}:` },
      ...(scope.since ? { createdAt: { gte: scope.since } } : {}),
    },
    include,
    orderBy: { createdAt: 'asc' },
  });
  return {
    appointments: upcoming.map((row) => upcomingLine(row, scope.timezone)),
    done: [
      ...mine.map((row) => doneLine(row, scope.timezone)),
      ...(await cancelledLines(tx, scope)),
      ...(await waitlistLines(tx, scope)),
    ],
    offers: await offerLines(tx, scope),
  };
}

/**
 * H-91: a future appointment cancelled since the conversation began (or since the summary), not
 * replaced by a remarcação. Without it the next turn saw no appointment, thought its own
 * "cancelei" was wrong, took it back and handed off (lab daily run 1, cancelar-no-prazo).
 */
async function cancelledLines(tx: Tx, scope: CommittedScope): Promise<string[]> {
  const rows = await tx.appointment.findMany({
    where: {
      contactId: scope.contactId,
      status: AppointmentStatus.cancelled,
      startsAt: { gte: scope.now },
      updatedAt: { gte: await sinceOf(tx, scope) },
      rescheduledTo: { is: null },
    },
    include: INCLUDE,
    orderBy: { updatedAt: 'asc' },
  });
  return rows.map((row) => CANCELLED_PREFIX + line(row, scope.timezone));
}

/**
 * H-95: a waitlist entry made since the conversation began. Without it the next turn saw nothing,
 * said "ainda não coloquei você na lista de espera" while the entry stood, and added a second
 * one (lab batch 6, sabado-lotado).
 */
async function waitlistLines(tx: Tx, scope: CommittedScope): Promise<string[]> {
  const rows = await tx.slotWaitlistEntry.findMany({
    where: {
      contactId: scope.contactId,
      status: WaitlistStatus.waiting,
      createdAt: { gte: await sinceOf(tx, scope) },
    },
    include: { service: true },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((row) => {
    const to = new Date(row.windowEnd.getTime() - LAST_INSTANT_MS);
    const window = windowLabel({ from: row.windowStart, to }, scope.timezone);
    return `${WAITLIST_PREFIX}${row.service.name}, ${window}`;
  });
}

/** The summary's cut, or the conversation's start when there is no summary. */
async function sinceOf(tx: Tx, scope: CommittedScope): Promise<Date> {
  if (scope.since) return scope.since;
  const conversation = await tx.conversation.findUniqueOrThrow({
    where: { id: scope.conversationId },
    select: { createdAt: true },
  });
  return conversation.createdAt;
}

/**
 * Lab batch 2: the slots of the latest offer, still ahead. Without them a later turn saw only
 * its own earlier text, doubted the times came from the tool and handed the booking off.
 */
async function offerLines(tx: Tx, scope: CommittedScope): Promise<string[]> {
  const offers = (await latestOffers(tx, scope.conversationId)).filter(
    (offer) => new Date(offer.startsAt) > scope.now,
  );
  const ids = [...new Set(offers.map((offer) => offer.serviceId))];
  const services = await tx.service.findMany({ where: { id: { in: ids } } });
  const names = new Map(services.map((service) => [service.id, service.name]));
  return offers.map(
    (offer) =>
      `${names.get(offer.serviceId) ?? ''}, ${whenLabel(new Date(offer.startsAt), scope.timezone)}`,
  );
}

function line(row: Row, timezone: string): string {
  const deposit = row.payments.map((payment) => DEPOSIT[payment.status]).find(Boolean);
  const state = deposit ? `${STATUS[row.status]}, ${deposit}` : STATUS[row.status];
  return `${row.service.name}, ${whenLabel(row.startsAt, timezone)} (${state})`;
}

/**
 * H-91: the id goes with each live appointment. Without it the model guessed one for
 * remarcar/cancelar and the tool answered "agendamento_nao_encontrado" (lab daily run 1).
 */
function upcomingLine(row: Row, timezone: string): string {
  return `${line(row, timezone)}${ID_LABEL}${row.id}`;
}

function doneLine(row: Row, timezone: string): string {
  return (row.rescheduledFromId ? MOVED_PREFIX : DONE_PREFIX) + line(row, timezone);
}
