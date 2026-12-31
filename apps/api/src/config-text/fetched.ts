import type {
  AutoMessageKind,
  ConfigState,
  FeatureState,
  NoticeGroup,
  RecoveryReason,
  TemplateKind,
} from '@app/core';

// H-277: the answers of the GET routes the settings chat reads (state.ts), and their addresses.

export interface Fetched {
  services: { services: ConfigState['services'] };
  availability: {
    timezone: string;
    rules: ConfigState['rules'];
    offerNearVisits: boolean;
    slotStartStepMinutes: number;
    nightlySummaryMinute: number;
    dailySummaryMinute: number;
  };
  knowledge: {
    items: ConfigState['knowledge'];
    unanswered: { ids: string[]; question: string; count: number }[];
  };
  profile: { name: string; cancelNoticeMinutes: number; profile: unknown };
  location: { location: ConfigState['place'] };
  locations: { locations: ConfigState['places'] };
  tone: ConfigState['tone'];
  professionals: { professionals: { id: string; name: string }[] };
  timeOffs: { timeOffs: TimeOff[] };
  settings: ConfigState['assistant'];
  playbook: { steps: unknown };
  preregistration: { fields: string[] };
  features: { features: FeatureState[] };
  onboarding: { specialty: string | null };
  anamnesis: ConfigState['anamnesis'];
  /** Refused (no field) while the feature is off. */
  reactivation: { inactiveDays?: number };
  usage: { capCents: number | null };
  /** Meta's templates: `available` only on the official WhatsApp. */
  official: {
    available: boolean;
    messages: { kind: TemplateKind; custom: boolean; currentText: string; defaultText: string }[];
  };
  discounts: { discounts: ConfigState['discounts'] };
  clients: { clients: ConfigState['clients'] };
  visits: Pick<ConfigState, 'visits' | 'waitlist'>;
  conversations: {
    id: string;
    contactId: string;
    personal: boolean;
    control: string;
    state: string;
    handoffReason: string | null;
    lastMessage: { at: string } | null;
  }[];
  charges: { charges: ConfigState['charges'] };
  payments: { enabled: boolean; status: string | null };
  reminders: { offsetsMinutes: number[] };
  switches: { confirmation: boolean; reminders: boolean; notices: NoticeGroup[] };
  weeklyReport: { enabled: boolean };
  autoMessages: {
    messages: { kind: AutoMessageKind; custom: string | null; defaultText: string }[];
  };
  returnAlert: { days: number };
  reviewRequest: { delayHours: number };
  leadFollowUp: ConfigState['messages']['leadFollowUp'];
  recovery: {
    reasons: { reason: RecoveryReason; text: string | null; defaultText: string }[];
  };
}
export type Path = keyof Fetched;

export const PATH = {
  services: '/api/services',
  availability: '/api/availability',
  knowledge: '/api/knowledge',
  profile: '/api/profile',
  location: '/api/location',
  locations: '/api/locations',
  tone: '/api/tone',
  professionals: '/api/professionals',
  timeOffs: '/api/time-offs',
  settings: '/api/assistant/settings',
  playbook: '/api/assistant/playbook',
  preregistration: '/api/assistant/preregistration',
  features: '/api/features',
  onboarding: '/api/onboarding',
  anamnesis: '/api/assistant/anamnesis',
  reactivation: '/api/reactivation',
  usage: '/api/usage',
  official: '/api/notifications/message-templates',
  discounts: '/api/discounts',
  clients: '/api/customers/returning',
  visits: '/api/agenda/visits',
  conversations: '/api/conversations',
  charges: '/api/payments/charges',
  payments: '/api/payments',
  reminders: '/api/notifications/reminders',
  switches: '/api/notifications/message-switches',
  weeklyReport: '/api/notifications/weekly-report',
  autoMessages: '/api/notifications/auto-messages',
  returnAlert: '/api/growth/return-alert',
  reviewRequest: '/api/growth/review-request',
  leadFollowUp: '/api/growth/lead-follow-up',
  recovery: '/api/growth/recovery',
} as const satisfies Record<Path, string>;

export interface TimeOff {
  id: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
  professionalId: string;
}
