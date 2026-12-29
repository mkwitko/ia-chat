import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.ts';
import { INVALID_TENANT_ID, TENANT_SETTING, isUuid } from './tenant-context.ts';

export * from './tenant-context.ts';
export * from '../generated/prisma/enums.ts';
export { Prisma } from '../generated/prisma/client.ts';

export type Tx = Prisma.TransactionClient;

export interface Db {
  /**
   * Runs fn in a transaction scoped to one tenant (RN-01). Every business query goes through here.
   * set_config(..., true) is local to the transaction, so a pooled connection never carries the
   * tenant into the next request.
   */
  withTenant<T>(
    tenantId: string,
    fn: (tx: Tx) => Promise<T>,
    options?: TenantTxOptions,
  ): Promise<T>;
  /** Unscoped client: only for tables without tenant_id. RLS still blocks tenant tables. */
  client: PrismaClient;
}

/**
 * Prisma's default is 5 s, too short for the transactions that hold a lock across a WhatsApp or
 * Google call: a slow provider delivered the message and the rollback made the retry send it again.
 * Longer than every provider timeout inside one (10 s), so the call fails first.
 */
export const TENANT_TX_MS = 30_000;

/** A job that makes several outside calls in one transaction may need even more. */
export interface TenantTxOptions {
  timeoutMs?: number;
}

export interface PoolOptions {
  max?: number;
}

export function createDb(connectionString: string, pool: PoolOptions = {}): Db {
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString, ...pool }) });
  return {
    client,
    async withTenant(tenantId, fn, options) {
      if (!isUuid(tenantId)) throw new Error(INVALID_TENANT_ID);
      return client.$transaction(
        async (tx) => {
          await tx.$queryRaw`select set_config(${TENANT_SETTING}, ${tenantId}, true)`;
          return fn(tx);
        },
        { timeout: options?.timeoutMs ?? TENANT_TX_MS },
      );
    },
  };
}

export * from './queue/definitions.ts';
export * from './queue/calendar-audit-now.ts';
export * from './templates/index.ts';
export {
  sendTenantJob,
  watchDeadLetters,
  workTenantQueue,
  type AfterCommit,
  type DeadLetter,
  type TenantJob,
} from './queue/tenant-job.ts';
export {
  ActorType,
  CONTROL_CHANGED_ACTION,
  LOOKS_PERSONAL_ACTION,
  notePersonalSuggestion,
  personalSuggested,
  ControlReason,
  setControl,
  type ControlChange,
} from './conversation/control.ts';
export {
  lockConversation,
  turnStillCurrent,
  recordOutbound,
  turnMayDeliver,
  type LockedConversation,
  type OutboundRecord,
} from './conversation/send-lock.ts';
export { findPendingDraft, type PendingDraft } from './conversation/draft.ts';
export * from './agenda/appointments.ts';
export { isKnownClient } from './customers/known-client.ts';
export { adoptCalendarEvent, type AdoptRequest } from './agenda/adopt.ts';
export { followCalendarTime, type FollowRequest } from './agenda/follow-calendar.ts';
export { bookFromChat, type ChatBookRequest } from './agenda/chat-booking.ts';
export { moveFromChat, type ChatMoveRequest } from './agenda/chat-reschedule.ts';
export * from './agenda/chat-reschedule-undo.ts';
export * from './queue/chat-reschedule-arm.ts';
export {
  calendarAccessToken,
  createCalendarResolver,
  googleClientOf,
  type ResolverOptions,
} from './calendar/resolver.ts';
export * from './calendar/link.ts';
export * from './calendar/reconcile.ts';
export { restoreEvent } from './calendar/sync.ts';
export * from './diagnosis/index.ts';
export { listUpcoming, type UpcomingView } from './agenda/upcoming.ts';
export { loadScope, slotsIn, type MovingVisit } from './agenda/availability.ts';
export { liveVisit, upcomingVisit } from './agenda/guards.ts';
export { closedOn, dayOnRequest } from './agenda/exceptions.ts';
export {
  findProfessional,
  performersOf,
  slotsAcross,
  type Performer,
  type ProfessionalSlot,
} from './agenda/professionals.ts';
export { latestOffers, offeredBefore, recordOffers, wasOfferedBefore } from './agenda/offers.ts';
export { dayBounds, isoDay, localDayRange, tomorrowCount } from './agenda/day.ts';
export { dailySummaryData, type DailySummaryData } from './agenda/daily-summary.ts';
export { vacationReturn } from './agenda/vacation.ts';
export {
  joinWaitlist,
  removeWaitlistEntry,
  updateWaitlistPreferences,
  waitlistBetween,
  type JoinRequest,
} from './agenda/waitlist.ts';
export {
  claimSlotOffer,
  expireWaitlist,
  freedSlots,
  OFFER_TTL_MINUTES,
  skipSlotOffer,
  type ClaimedOffer,
} from './agenda/slot-offers.ts';
export { heldSlots, type HeldSlot } from './agenda/holds.ts';
export {
  AgendaError,
  AgendaFailure,
  MAX_FUTURE_APPOINTMENTS,
  isExclusionViolation,
  type AgendaResult,
  type AppointmentView,
} from './agenda/types.ts';
export * from './ops-events.ts';
export { Attendance, markAttendance, type MarkRequest } from './agenda/attendance.ts';
export { NOT_BOOKED_AFTER_DAYS, deriveStage, type StageFacts } from './customers/stage.ts';
export { loadFacts, stageOf, type ContactFacts } from './customers/facts.ts';
export { logStage, syncStage, withStageSync, type StageSync } from './customers/sync.ts';
export { ManualStageError, setManualStage, type ManualStage } from './customers/manual.ts';
export { ConsentActor, recordConsent, type ConsentChange } from './customers/consent.ts';
export {
  reactivationCandidates,
  type CandidateQuery,
  type ReactivationCandidate,
} from './reactivation/candidates.ts';
export {
  GateRefusal,
  MessageCategory,
  proactiveGate,
  type GateInput,
  type GateResult,
} from './reminders/gate.ts';
export { cancelPendingMessages, scheduleMessages } from './reminders/schedule.ts';
export { createAnamnesisForm, type NewForm } from './anamnesis/forms.ts';
export * from './booking-link/links.ts';
export * from './patient-payments/charges.ts';
export { confirmAppointment, confirmIn, type ConfirmRequest } from './agenda/confirm.ts';
export { applyPayment, markSubscriptionCancelled } from './billing/apply.ts';
export { handleBillingEvent, EventOutcome } from './billing/events.ts';
export { tenantFeeCents } from './results/fee.ts';
export {
  MIN_SAMPLE,
  recoveredMoney,
  type RecoveredMoney,
  type RecoveredWeek,
} from './results/recovered.ts';
export { valueAttribution, type Attributed, type ValueAttribution } from './results/attribution.ts';
export {
  UNANSWERED_AFTER_HOURS,
  aiCostMicroUsd,
  leadConversion,
  leadsByStage,
  resolvedByAssistant,
  waitingConversations,
  type Ratio,
  type StageRow,
} from './results/pilot-metrics.ts';
export {
  contactPackages,
  endingPackages,
  type EndingPackage,
  type PackageBalance,
  type PackageEntryView,
} from './packages/balance.ts';
export { registerPackage, type PackagePurchase } from './packages/register.ts';
export { currentDiscountOffers } from './discounts/offers.ts';
export {
  adjustPackage,
  MANUAL_REASONS,
  PackageError,
  type AdjustResult,
  type Adjustment,
  type ManualReason,
} from './packages/adjust.ts';
export * from './features.ts';
export {
  activeConversations,
  firstResponse,
  handedOffConversations,
  withYouConversations,
  type ResponseTime,
  type TimeRange,
} from './conversation-stats.ts';
export * from './journey/emit.ts';
export * from './facts/facts.ts';
export * from './insights/index.ts';
