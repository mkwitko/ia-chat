// JOR-02 (H-126): the patient's journey in nine stages. The stage moves only on a system event
// (a message arrived, a tool or the panel wrote to the agenda); never on what a model inferred.
// The values mirror the Prisma enums `JourneyStage` and `JourneyEventKind` (packages/db).

export const JourneyStage = {
  newContact: 'new_contact',
  interest: 'interest',
  serviceClarified: 'service_clarified',
  slotsOffered: 'slots_offered',
  bookingStarted: 'booking_started',
  booked: 'booked',
  confirmed: 'confirmed',
  attended: 'attended',
  followUp: 'follow_up',
} as const;
export type JourneyStage = (typeof JourneyStage)[keyof typeof JourneyStage];

export const JourneyEvent = {
  patientMessage: 'patient_message',
  priceAsked: 'price_asked',
  slotsOffered: 'slots_offered',
  /** The assistant tried to book and was refused, or proposed the booking (approve mode). */
  bookingStarted: 'booking_started',
  booked: 'booked',
  confirmed: 'confirmed',
  attended: 'attended',
  noShow: 'no_show',
  cancelled: 'cancelled',
  followUpDue: 'follow_up_due',
} as const;
export type JourneyEvent = (typeof JourneyEvent)[keyof typeof JourneyEvent];

/** Who caused the event. */
export const JourneySource = {
  patient: 'patient',
  assistant: 'assistant',
  professional: 'professional',
  system: 'system',
} as const;
export type JourneySource = (typeof JourneySource)[keyof typeof JourneySource];

const ORDER: readonly JourneyStage[] = Object.values(JourneyStage);
const rank = (stage: JourneyStage) => ORDER.indexOf(stage);

/** Where each forward event points; the stage only moves forward to it. */
const TARGET: Readonly<Record<JourneyEvent, JourneyStage>> = {
  [JourneyEvent.patientMessage]: JourneyStage.newContact,
  [JourneyEvent.priceAsked]: JourneyStage.interest,
  [JourneyEvent.slotsOffered]: JourneyStage.slotsOffered,
  [JourneyEvent.bookingStarted]: JourneyStage.bookingStarted,
  [JourneyEvent.booked]: JourneyStage.booked,
  [JourneyEvent.confirmed]: JourneyStage.confirmed,
  [JourneyEvent.attended]: JourneyStage.attended,
  [JourneyEvent.followUpDue]: JourneyStage.followUp,
  // The only way back: no booking left, the service is still known.
  [JourneyEvent.noShow]: JourneyStage.serviceClarified,
  [JourneyEvent.cancelled]: JourneyStage.serviceClarified,
};
const GOES_BACK: ReadonlySet<JourneyEvent> = new Set([JourneyEvent.noShow, JourneyEvent.cancelled]);
const AFTER_VISIT: ReadonlySet<JourneyStage> = new Set([
  JourneyStage.attended,
  JourneyStage.followUp,
]);

/** Pure reducer: an event out of order never moves the stage back (except cancel and no-show). */
export function nextStage(stage: JourneyStage | null, event: JourneyEvent): JourneyStage | null {
  const target = TARGET[event];
  if (GOES_BACK.has(event) || event === JourneyEvent.attended) return target;
  if (event === JourneyEvent.followUpDue) return stage === JourneyStage.attended ? target : stage;
  if (stage === null) return target;
  // After a visit only a new booking starts the next cycle.
  if (AFTER_VISIT.has(stage)) return event === JourneyEvent.booked ? target : stage;
  return rank(target) > rank(stage) ? target : stage;
}

// "quanto custa", "qual o valor", "preço": a word signal like H-122; only the boolean is kept.
const PRICE_WORDS = [
  /(?<!\p{L})quanto\s+(?:custa|cobra|fica|sai|[ée]|que\s+[ée])(?!\p{L})/iu,
  /(?<!\p{L})(?:valor|valores|pre[çc]o|pre[çc]os)(?!\p{L})/iu,
];

export const asksPrice = (text: string): boolean => PRICE_WORDS.some((word) => word.test(text));
