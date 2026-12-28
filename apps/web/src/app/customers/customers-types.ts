// Mirrors the API (customers, home, attendance); the web does not import server code.

export const Stage = {
  newContact: 'new_contact',
  booked: 'booked',
  attended: 'attended',
  notBooked: 'not_booked',
  lost: 'lost',
} as const;
export type Stage = (typeof Stage)[keyof typeof Stage];

export const Origin = {
  whatsappDirect: 'whatsapp_direct',
  referral: 'referral',
  site: 'site',
  adClick: 'ad_click',
  imported: 'imported',
  manual: 'manual',
} as const;
export type Origin = (typeof Origin)[keyof typeof Origin];

export const LostReason = {
  price: 'price',
  distance: 'distance',
  chooseOther: 'chose_other',
  noLongerNeeded: 'no_longer_needed',
  wrongNumber: 'wrong_number',
  other: 'other',
} as const;
export type LostReason = (typeof LostReason)[keyof typeof LostReason];

export const ConsentKind = { optIn: 'opt_in', optOut: 'opt_out' } as const;
export type ConsentKind = (typeof ConsentKind)[keyof typeof ConsentKind];

export const ConsentSource = {
  patientMessage: 'patient_message',
  ownerPanel: 'owner_panel',
  backfill: 'backfill',
  form: 'form',
  ownerImport: 'owner_import',
} as const;
export type ConsentSource = (typeof ConsentSource)[keyof typeof ConsentSource];

export const ConsentCategory = { service: 'service', marketing: 'marketing', all: 'all' } as const;
export type ConsentCategory = (typeof ConsentCategory)[keyof typeof ConsentCategory];

export const StageSource = { derived: 'derived', manual: 'manual' } as const;
export type StageSource = (typeof StageSource)[keyof typeof StageSource];

export const Outcome = { attended: 'attended', noShow: 'no_show' } as const;
export type Outcome = (typeof Outcome)[keyof typeof Outcome];

export interface CustomerSummary {
  id: string;
  name: string | null;
  phone: string | null;
  origin: Origin;
  originRef: string | null;
  stage: Stage;
  lostReason: LostReason | null;
  optedOut: boolean;
  lastContactAt: string | null;
  nextAppointmentAt: string | null;
  conversationId: string | null;
  attendedCount: number;
  /** H-58: the owner's tags; empty while the CRM feature is off. */
  tags: string[];
}

export interface CustomerAppointment {
  id: string;
  startsAt: string;
  status: string;
  serviceName: string;
}

export interface ConsentEntry {
  id: string;
  kind: ConsentKind;
  category: ConsentCategory;
  source: ConsentSource;
  actorType: string;
  noticeText: string | null;
  at: string;
}

export interface StageEntry {
  id: string;
  from: Stage | null;
  to: Stage;
  source: StageSource;
  lostReason: LostReason | null;
  at: string;
}

/** Same names as the Prisma enum `DayPeriod` (H-80). */
export const DayPeriod = {
  morning: 'morning',
  afternoon: 'afternoon',
  evening: 'evening',
} as const;
export type DayPeriod = (typeof DayPeriod)[keyof typeof DayPeriod];

/** H-80: what the assistant uses to address the client and rank free slots. */
export interface CustomerPreferences {
  callName: string | null;
  preferredPeriod: DayPeriod | null;
  /** 0 = Sunday. */
  preferredWeekdays: number[];
  /** H-281: already a client before the system; the automatic messages use it. */
  returningClient: boolean;
}

export interface CustomerDetail extends CustomerSummary {
  createdAt: string;
  /** H-58: the private note; null while the CRM feature is off. */
  notes: string | null;
  /** H-82: optional e-mail. */
  email: string | null;
  preferences: CustomerPreferences;
  conversations: number;
  appointments: CustomerAppointment[];
  consent: ConsentEntry[];
  stages: StageEntry[];
}
