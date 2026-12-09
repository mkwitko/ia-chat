import * as z from 'zod';
import { JourneyStage } from '../journey/journey.ts';

// JOR-05 (H-130): contextual recovery. Where the client stopped (the journey stage, JOR-02, and
// the agenda) picks the reason; each reason has one text the owner approved. The values mirror
// the Prisma enum `RecoveryReason` (packages/db).

export const RecoveryReason = {
  askedPrice: 'asked_price',
  slotsNotChosen: 'slots_not_chosen',
  bookingUnfinished: 'booking_unfinished',
  cancelled: 'cancelled',
  noShow: 'no_show',
  packageFinished: 'package_finished',
} as const;
export type RecoveryReason = (typeof RecoveryReason)[keyof typeof RecoveryReason];

export const RECOVERY_REASONS: readonly RecoveryReason[] = Object.values(RecoveryReason);

/** One message per reason and contact within this many days (H-130). */
export const RECOVERY_REPEAT_DAYS = 90;
export const RECOVERY_MAX_TEXT = 600;

export type RecoveryTexts = Partial<Record<RecoveryReason, string>>;

const textsSchema = z.partialRecord(z.enum(RecoveryReason), z.string().trim().min(1));

/** `tenants.recovery_texts`: the approved text per reason; anything malformed counts as none. */
export function parseRecoveryTexts(value: unknown): RecoveryTexts {
  const parsed = textsSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

/** The agenda setback that sent the stage back to "service clarified". */
export const Setback = { cancelled: 'cancelled', noShow: 'no_show' } as const;
export type Setback = (typeof Setback)[keyof typeof Setback];

export interface RecoverySignals {
  stage: JourneyStage | null;
  /** The last cancel or no-show of the contact, if any. */
  setback: Setback | null;
  /** The contact's latest package has no session left. */
  packageFinished: boolean;
  /** A live booking ahead: there is nothing to recover. */
  bookedAhead: boolean;
}

const BY_STAGE: Partial<Record<JourneyStage, RecoveryReason>> = {
  [JourneyStage.interest]: RecoveryReason.askedPrice,
  [JourneyStage.slotsOffered]: RecoveryReason.slotsNotChosen,
  [JourneyStage.bookingStarted]: RecoveryReason.bookingUnfinished,
};

const BY_SETBACK: Record<Setback, RecoveryReason> = {
  [Setback.cancelled]: RecoveryReason.cancelled,
  [Setback.noShow]: RecoveryReason.noShow,
};

const AFTER_VISIT: ReadonlySet<JourneyStage> = new Set([
  JourneyStage.attended,
  JourneyStage.followUp,
]);

/** Stages from which a reason can come: the sweep looks only at these (and at plain leads). */
export const RECOVERY_STAGES: readonly JourneyStage[] = [
  JourneyStage.interest,
  JourneyStage.slotsOffered,
  JourneyStage.bookingStarted,
  JourneyStage.serviceClarified,
  JourneyStage.attended,
  JourneyStage.followUp,
];

/** Where the client stopped, or null when no reason applies (then the generic lead text, H-44). */
export function recoveryReasonOf(signals: RecoverySignals): RecoveryReason | null {
  const { stage, setback } = signals;
  if (signals.bookedAhead || stage === null) return null;
  if (AFTER_VISIT.has(stage))
    return signals.packageFinished ? RecoveryReason.packageFinished : null;
  if (stage === JourneyStage.serviceClarified) return setback ? BY_SETBACK[setback] : null;
  return BY_STAGE[stage] ?? null;
}

// H-130: the proactive message never carries a time or a price (they go stale; the assistant
// offers them in its reply, from the tools).
const TIME_OR_PRICE = [
  /R\$/iu,
  /\d\s*reais(?!\p{L})/iu,
  /(?<!\d)\d{1,2}\s*[h:]\s*\d{0,2}(?!\p{L})/iu,
];

export function hasTimeOrPrice(text: string): boolean {
  return TIME_OR_PRICE.some((pattern) => pattern.test(text));
}
