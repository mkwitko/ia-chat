import type { NoticeGroup } from '../notices.ts';
import type { DayPeriod } from '../agenda/spread.ts';
import type { ToneAnswers } from '../tone/tone.ts';
import type { DiscountRule } from '../discounts.ts';
import type { FeatureState } from '../features.ts';
import type { PlaybookStep } from '../playbook/playbook.ts';
import type { ServiceDetails } from '../profile/service-details.ts';
import type { AnamnesisQuestion } from '../anamnesis/questions.ts';
import type { AnyMessageKey } from './message-texts.ts';
import type { Window } from './windows.ts';

/** What the owner's account holds now, read through the same GET routes the screens use. */
export interface ConfigState {
  /** Today on the clinic's wall clock, AAAA-MM-DD. */
  today: string;
  services: ({
    id: string;
    name: string;
    durationMinutes: number;
    priceCents: number;
    visibleToPatient: boolean;
  } & ServiceDetails)[];
  /** The first professional's weekly windows (the panel's default agenda). */
  rules: ({ weekday: number } & Window)[];
  knowledge: { id: string; question: string; answer: string | null }[];
  /** What clients asked and the assistant could not answer, alike ones together. */
  unanswered: { id: string; ids: string[]; question: string; count: number }[];
  profile: { name: string; cancelNoticeMinutes: number; businessProfile: unknown };
  /** H-274: offers first the times beside the visits already booked. */
  nearVisits: boolean;
  /** The main place; null when none is registered. */
  place: { address: string | null; arrivalInstructions: string | null } | null;
  tone: { professionalName: string; answers: ToneAnswers; examples: string[] };
  /** Who serves, each with their own agenda; one in most accounts. */
  professionals: ProfessionalAgenda[];
  timeOffs: { id: string; text: string; professionalId: string }[];
  /** Every registered place; the first is the main one. */
  places: {
    id: string;
    name: string;
    address: string | null;
    arrivalInstructions: string | null;
  }[];
  agenda: { slotStep: number; nightlySummaryMinute: number; dailySummaryMinute: number };
  assistant: {
    autonomy: string;
    identityMode: string;
    assistantName: string;
    resumeAfterMinutes: number | null;
  };
  /** The owner's roteiro (H-77). */
  playbook: PlaybookStep[];
  preregistration: string[];
  features: FeatureState[];
  discounts: DiscountRule[];
  /** The clinic's timezone, for the times of the agenda. */
  timezone: string;
  /** H-287: the live appointments around today, earliest first; never written in the prompt. */
  visits: VisitRef[];
  waitlist: { id: string; contactId: string; who: string; service: string }[];
  /** H-284: read to find who the owner named; never written in the prompt. */
  clients: ClientRef[];
  /** H-289: the latest conversations, who needs the owner first; no text of a message in here. */
  conversations: ConversationRef[];
  /** Newest first. */
  charges: ChargeRef[];
  /** The account that receives from clients is approved. */
  paymentsReady: boolean;
  /** The main area (onboarding step 1). */
  specialty: string | null;
  /** H-81: the form itself, never an answer. `questions` is null until the owner saves them. */
  anamnesis: { enabled: boolean; trigger: string; questions: AnamnesisQuestion[] | null };
  /** Null while the feature is off. */
  reactivationDays: number | null;
  /** The limit of extra spending; null = none. */
  usageCapCents: number | null;
  messages: {
    /** H-290: the switches of the messages that are not a feature. */
    confirmationOn: boolean;
    remindersOn: boolean;
    /** H-303: the notices to the owner that are on, of the ones that can be turned off. */
    noticesOn: NoticeGroup[];
    reminderOffsets: number[];
    returnAfterDays: number;
    reviewDelayHours: number;
    weeklyReport: boolean;
    leadFollowUp: { days: number; text: string | null; defaultText: string };
    /** `custom` is the owner's own text, null when there is none. */
    texts: { key: AnyMessageKey; custom: string | null; defaultText: string }[];
  };
}

export interface ClientRef {
  id: string;
  name: string | null;
  phone: string | null;
  /** The "Já é meu cliente" mark (H-281). */
  returning: boolean;
  email: string | null;
  /** ContactOrigin (packages/db). */
  origin: string;
  callName: string | null;
  preferredPeriod: DayPeriod | null;
  /** 0 = Sunday. */
  preferredWeekdays: number[];
  /** Empty while the CRM feature is off. */
  tags: string[];
  /** Only while the client counts as lost. */
  lostReason: string | null;
  /** Asked to stop the automatic messages. */
  optedOut: boolean;
  /** What the client bought, oldest first. */
  packages: { id: string; name: string; sessions: number; used: number }[];
}

export interface ConversationRef {
  id: string;
  contactId: string;
  /** The owner has it; otherwise the assistant answers. */
  withYou: boolean;
  personal: boolean;
  /** Waiting for the owner to answer or to approve a draft. */
  waiting: boolean;
  urgent: boolean;
  /** The last message, as an instant. */
  since: string | null;
}

export interface ChargeRef {
  id: string;
  contactId: string;
  amountCents: number;
  description: string;
  dueDate: string;
  /** ChargeState. */
  status: string;
}

export interface VisitRef {
  id: string;
  contactId: string;
  /** "Ana", or "Ana (marcado por Carlos)" when the booking is for someone else. */
  who: string;
  /** The booking is for someone other than the contact. */
  attendee: boolean;
  serviceId: string;
  service: string;
  professionalId: string;
  /** Local day (AAAA-MM-DD) and time (HH:MM). */
  day: string;
  time: string;
  started: boolean;
  /** AppointmentStatus (packages/db). */
  status: string;
}

/** Dates and weekdays that do not follow the weekly hours (spec 05). */
export interface AgendaExceptions {
  /** Weekdays and dates arranged case by case ("sob consulta"). */
  weekdays: number[];
  dates: string[];
  overrides: { date: string; windows: Window[] }[];
}
export interface ProfessionalAgenda {
  id: string;
  name: string;
  /** What they perform; empty = every service (H-45). */
  serviceIds: string[];
  rules: ({ weekday: number } & Window)[];
  exceptions: AgendaExceptions;
}

/** The weekly windows of one professional; without one, the first's. */
export const rulesOf = (state: ConfigState, id: string | undefined): ConfigState['rules'] =>
  state.professionals.find((one) => one.id === id)?.rules ?? state.rules;
export const agendaOf = (
  state: ConfigState,
  id: string | undefined,
): ProfessionalAgenda | undefined =>
  id ? state.professionals.find((one) => one.id === id) : state.professionals[0];
