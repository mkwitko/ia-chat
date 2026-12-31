import { NOTICE_GROUPS } from '../notices.ts';
import { Feature, FEATURE_PLAN } from '../features.ts';
import { LEAD_FOLLOW_UP_DEFAULT_TEXT } from '../growth/lead-follow-up.ts';
import { RECOVERY_DEFAULT_TEXTS } from '../recovery/texts.ts';
import { RECOVERY_REASONS } from '../recovery/recovery.ts';
import { AUTO_MESSAGE_DEFAULTS, AutoMessageKind } from '../reminders/auto-messages.ts';
import { DEFAULT_ANSWERS } from '../tone/tone.ts';
import type { Raw } from './model.ts';
import type { ClientRef, ConfigState } from './state.ts';

// Fictitious account of the settings chat, for tests and the live lab (apps/api/scripts).

export const PROFESSIONAL_ID = '55555555-5555-4555-8555-555555555555';

const PROFESSIONAL_NAME = 'Dr. Exemplo';
const DAY = 1_440;

export const EMPTY_ACCOUNT: ConfigState = {
  today: '2027-01-04',
  services: [],
  rules: [],
  knowledge: [],
  unanswered: [],
  profile: { name: 'Consultório Exemplo', cancelNoticeMinutes: 120, businessProfile: {} },
  nearVisits: false,
  place: null,
  places: [],
  tone: { professionalName: PROFESSIONAL_NAME, answers: DEFAULT_ANSWERS, examples: ['oi'] },
  professionals: [
    {
      id: PROFESSIONAL_ID,
      name: PROFESSIONAL_NAME,
      serviceIds: [],
      rules: [],
      exceptions: { weekdays: [], dates: [], overrides: [] },
    },
  ],
  timeOffs: [],
  agenda: { slotStep: 0, nightlySummaryMinute: 1_200, dailySummaryMinute: 420 },
  assistant: {
    autonomy: 'approve',
    identityMode: 'assistant',
    assistantName: 'Assistente virtual',
    resumeAfterMinutes: null,
  },
  playbook: [],
  preregistration: [],
  features: Object.values(Feature).map((feature) => ({
    feature,
    plan: FEATURE_PLAN[feature],
    included: feature !== Feature.reactivation,
    enabled: false,
  })),
  discounts: [],
  clients: [],
  timezone: 'America/Sao_Paulo',
  visits: [],
  waitlist: [],
  conversations: [],
  charges: [],
  paymentsReady: false,
  specialty: null,
  anamnesis: { enabled: false, trigger: 'after_first_booking', questions: null },
  reactivationDays: null,
  usageCapCents: null,
  messages: {
    confirmationOn: true,
    remindersOn: true,
    noticesOn: [...NOTICE_GROUPS],
    reminderOffsets: [DAY],
    returnAfterDays: 30,
    reviewDelayHours: 3,
    weeklyReport: true,
    leadFollowUp: { days: 2, text: null, defaultText: LEAD_FOLLOW_UP_DEFAULT_TEXT },
    texts: [
      ...Object.values(AutoMessageKind).map((key) => ({
        key,
        custom: null,
        defaultText: AUTO_MESSAGE_DEFAULTS[key],
      })),
      { key: 'lead', custom: null, defaultText: LEAD_FOLLOW_UP_DEFAULT_TEXT },
      ...RECOVERY_REASONS.map((reason) => ({
        key: `recovery_${reason}` as const,
        custom: null,
        defaultText: RECOVERY_DEFAULT_TEXTS[reason],
      })),
    ],
  },
};

/** A client nobody filled in yet. */
export const BLANK_CLIENT: Omit<ClientRef, 'id' | 'name' | 'phone'> = {
  returning: false,
  email: null,
  origin: 'whatsapp_direct',
  callName: null,
  preferredPeriod: null,
  preferredWeekdays: [],
  tags: [],
  lostReason: null,
  optedOut: false,
  packages: [],
};

/** A change as the model writes it, with every field it did not use. */
export const BLANK_CHANGE: Omit<Raw, 'kind'> = {
  weekday: null,
  windows: null,
  serviceId: null,
  priceCents: null,
  durationMinutes: null,
  fromDay: null,
  toDay: null,
  fromTime: null,
  toTime: null,
  reason: null,
  knowledgeId: null,
  question: null,
  answer: null,
  profileField: null,
  profileValue: null,
  serviceName: null,
  placeField: null,
  placeValue: null,
  enabled: null,
  toneField: null,
  toneValue: null,
  professionalId: null,
  setting: null,
  feature: null,
  message: null,
  detail: null,
  value: null,
  percent: null,
  sessions: null,
  condition: null,
  remove: null,
  edit: null,
  target: null,
  clients: null,
  clientField: null,
  newPhone: null,
};
