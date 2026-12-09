import { discountOffers, type DiscountRule } from '../discounts.ts';
import { SetupCopy as Copy } from './setup-copy.ts';

// H-128 (JOR-04): what is missing or contradicts itself before (and after) the assistant is on.
// Pure rules over a picture of the setup; only blockers stop the activation, and a consultório
// already on is never switched off by them (the owner just sees the warning).

export const Severity = { blocker: 'blocker', warning: 'warning' } as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

export const SetupIssueCode = {
  whatsappMissing: 'whatsapp_missing',
  hoursMissing: 'hours_missing',
  noVisibleService: 'no_visible_service',
  serviceWithoutProfessional: 'service_without_professional',
  zeroPrice: 'zero_price',
  shortNoticePolicy: 'short_notice_policy',
  knowledgePrice: 'knowledge_price',
  knowledgeTime: 'knowledge_time',
  healthPreparation: 'health_preparation',
  pixWithoutKey: 'pix_without_key',
  calendarError: 'calendar_error',
  firstVisitMissing: 'first_visit_missing',
} as const;
export type SetupIssueCode = (typeof SetupIssueCode)[keyof typeof SetupIssueCode];

/** The panel screen that fixes the issue; the web maps it to a route. */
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

export interface SetupIssue {
  code: SetupIssueCode;
  severity: Severity;
  text: string;
  fix: FixTarget;
}

/** An active service the patient can see. */
export interface SnapshotService {
  id: string;
  name: string;
  priceCents: number;
  /** Professionals who perform it (H-45: one with no link performs every service). */
  performers: number;
  /** The preparation text has a word of the health list (H-79). */
  preparationMentionsHealth: boolean;
}

/** An active knowledge answer, read by code: its amounts in cents and its clock times (HH:MM). */
export interface SnapshotKnowledge {
  question: string;
  cents: readonly number[];
  times: readonly string[];
}

export interface SetupSnapshot {
  whatsappConnected: boolean;
  hoursSet: boolean;
  services: readonly SnapshotService[];
  packagesCents: readonly number[];
  discounts: readonly DiscountRule[];
  cancelNoticeMinutes: number;
  /** A cancellation rule in words, clinic-wide or on a service. */
  writtenPolicy: boolean;
  knowledge: readonly SnapshotKnowledge[];
  /** Weekly hours as minutes of the day. */
  hours: readonly { startMinute: number; endMinute: number }[];
  pixChargeOn: boolean;
  pixKeySet: boolean;
  calendarError: boolean;
  /** The area's policy is a health one (spec 11). */
  healthArea: boolean;
}

const DAY_NOTICE_MINUTES = 1_440;
const MINUTES_PER_HOUR = 60;
/** Same reading as the first-visit gate (packages/agent first-visit.ts, H-118). */
const FIRST_VISIT_SERVICE = /primeir|avalia|inicial/i;
const TIME_PARTS = ':';

const blocker = (code: SetupIssueCode, fix: FixTarget, text: string): SetupIssue => ({
  code,
  severity: Severity.blocker,
  fix,
  text,
});
const warning = (code: SetupIssueCode, fix: FixTarget, text: string): SetupIssue => ({
  code,
  severity: Severity.warning,
  fix,
  text,
});

function blockers(snapshot: SetupSnapshot): SetupIssue[] {
  const found: SetupIssue[] = [];
  const { whatsappMissing, hoursMissing, noVisibleService, serviceWithoutProfessional } =
    SetupIssueCode;
  if (!snapshot.whatsappConnected)
    found.push(blocker(whatsappMissing, FixTarget.whatsapp, Copy.whatsappMissing));
  if (!snapshot.hoursSet) found.push(blocker(hoursMissing, FixTarget.hours, Copy.hoursMissing));
  if (snapshot.services.length === 0)
    found.push(blocker(noVisibleService, FixTarget.services, Copy.noVisibleService));
  for (const service of snapshot.services.filter((one) => one.performers === 0))
    found.push(
      blocker(
        serviceWithoutProfessional,
        FixTarget.professionalServices,
        Copy.serviceWithoutProfessional(service.name),
      ),
    );
  return found;
}

function serviceWarnings(snapshot: SetupSnapshot): SetupIssue[] {
  const { zeroPrice, healthPreparation, firstVisitMissing } = SetupIssueCode;
  const free = snapshot.services.filter((service) => service.priceCents === 0);
  const health = snapshot.services.filter((service) => service.preparationMentionsHealth);
  const noFirstVisit =
    snapshot.healthArea &&
    snapshot.services.length > 0 &&
    !snapshot.services.some((service) => FIRST_VISIT_SERVICE.test(service.name));
  return [
    ...free.map((one) => warning(zeroPrice, FixTarget.services, Copy.zeroPrice(one.name))),
    ...health.map((one) =>
      warning(healthPreparation, FixTarget.services, Copy.healthPreparation(one.name)),
    ),
    ...(noFirstVisit
      ? [warning(firstVisitMissing, FixTarget.services, Copy.firstVisitMissing)]
      : []),
  ];
}

/** Every amount the assistant may say: prices, packages, discounts and discounted prices. */
function knownCents(snapshot: SetupSnapshot): Set<number> {
  const offers = discountOffers(snapshot.discounts, snapshot.services);
  return new Set([
    ...snapshot.services.map((service) => service.priceCents),
    ...snapshot.packagesCents,
    ...offers.flatMap((offer) => [offer.discountCents, offer.finalCents]),
  ]);
}

const minuteOf = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(TIME_PARTS).map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
};

/** A time is fine when some weekly rule covers it, ends included ("das 8h às 18h"). */
const withinHours = (snapshot: SetupSnapshot, time: string): boolean =>
  snapshot.hours.some(
    (rule) => minuteOf(time) >= rule.startMinute && minuteOf(time) <= rule.endMinute,
  );

function knowledgeWarnings(snapshot: SetupSnapshot): SetupIssue[] {
  const known = knownCents(snapshot);
  const { knowledgePrice, knowledgeTime } = SetupIssueCode;
  return snapshot.knowledge.flatMap((item) => {
    const found: SetupIssue[] = [];
    const price = item.cents.find((cents) => !known.has(cents));
    if (price !== undefined)
      found.push(
        warning(knowledgePrice, FixTarget.knowledge, Copy.knowledgePrice(item.question, price)),
      );
    const time = item.times.find((one) => snapshot.hoursSet && !withinHours(snapshot, one));
    if (time !== undefined)
      found.push(
        warning(knowledgeTime, FixTarget.knowledge, Copy.knowledgeTime(item.question, time)),
      );
    return found;
  });
}

function settingWarnings(snapshot: SetupSnapshot): SetupIssue[] {
  const { shortNoticePolicy, pixWithoutKey, calendarError } = SetupIssueCode;
  const found: SetupIssue[] = [];
  if (snapshot.writtenPolicy && snapshot.cancelNoticeMinutes < DAY_NOTICE_MINUTES)
    found.push(warning(shortNoticePolicy, FixTarget.payments, Copy.shortNoticePolicy));
  if (snapshot.pixChargeOn && !snapshot.pixKeySet)
    found.push(warning(pixWithoutKey, FixTarget.pix, Copy.pixWithoutKey));
  if (snapshot.calendarError)
    found.push(warning(calendarError, FixTarget.calendar, Copy.calendarError));
  return found;
}

/** Blockers first, then warnings, each in a fixed order. */
export function checkSetup(snapshot: SetupSnapshot): SetupIssue[] {
  return [
    ...blockers(snapshot),
    ...serviceWarnings(snapshot),
    ...settingWarnings(snapshot),
    ...knowledgeWarnings(snapshot),
  ];
}

/** What stops the activation, or null. */
export function activationBlocker(issues: readonly SetupIssue[]): SetupIssueCode | null {
  return issues.find((one) => one.severity === Severity.blocker)?.code ?? null;
}
