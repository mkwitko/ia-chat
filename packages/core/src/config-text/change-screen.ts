import { Feature } from '../features.ts';
import { Removable } from './change-account.ts';
import { isClientChange } from './change-client.ts';
import { ChangeKind, ProfileField, type Change } from './change.ts';
import { clientLabel } from './client-find.ts';
import { ConfigScreen, SCREEN_LINK, type ScreenLink } from './screens.ts';
import type { SettingKey } from './settings.ts';
import type { ConfigState } from './state.ts';

// H-280: the panel screen where each change of the settings chat shows up, so the owner can go and
// see it. Decided here, never by the model; a new kind or setting without a screen does not compile.

const S = ConfigScreen;

const SETTING_SCREEN: Readonly<Record<SettingKey, ConfigScreen>> = {
  professionalName: S.tone,
  description: S.business,
  phone: S.business,
  website: S.business,
  social: S.business,
  otherSocial: S.business,
  reviewLink: S.business,
  welcomeMessage: S.business,
  paymentMethods: S.payments,
  cancellationPolicy: S.payments,
  serviceFormats: S.area,
  homeArea: S.area,
  insurances: S.area,
  privateOnly: S.area,
  reimbursementReceipt: S.area,
  audience: S.area,
  preparation: S.area,
  autonomy: S.autonomy,
  identityMode: S.autonomy,
  assistantName: S.autonomy,
  resumeAfter: S.autonomy,
  preregistration: S.preregistration,
  slotStep: S.hours,
  nightlySummary: S.notifications,
  dailySummary: S.notifications,
  weeklyReport: S.notifications,
  reminders: S.autoMessages,
  returnAfterDays: S.autoMessages,
  reviewDelayHours: S.autoMessages,
  leadFollowUpDays: S.autoMessages,
};

const FEATURE_SCREEN: Readonly<Record<Feature, ConfigScreen>> = {
  [Feature.audioTranscription]: S.assistant,
  [Feature.ocrIdCard]: S.assistant,
  [Feature.ocrMedicalRequest]: S.assistant,
  [Feature.packageBalance]: S.assistant,
  [Feature.recoveredReport]: S.assistant,
  [Feature.qualityReport]: S.assistant,
  [Feature.crm]: S.assistant,
  [Feature.waitlist]: S.autoMessages,
  [Feature.noShowFollowUp]: S.autoMessages,
  [Feature.leadFollowUp]: S.autoMessages,
  [Feature.reviewRequest]: S.autoMessages,
  [Feature.reactivation]: S.autoMessages,
  [Feature.returnAlert]: S.autoMessages,
  [Feature.satisfactionSurvey]: S.autoMessages,
  [Feature.noShowRiskReminder]: S.autoMessages,
  [Feature.reminderButtons]: S.autoMessages,
  [Feature.patientPreregistration]: S.preregistration,
  [Feature.dailySummary]: S.notifications,
  [Feature.serviceDiscounts]: S.discounts,
};

const REMOVED_FROM: Readonly<Record<Removable, ConfigScreen>> = {
  [Removable.service]: S.services,
  [Removable.faq]: S.knowledge,
  [Removable.timeOff]: S.timeOff,
  [Removable.discount]: S.discounts,
  [Removable.place]: S.address,
  [Removable.package]: S.packages,
  [Removable.playbookStep]: S.playbook,
  [Removable.neverWord]: S.tone,
  [Removable.dateHours]: S.timeOff,
  [Removable.unanswered]: S.knowledge,
};

const SCREEN_OF: {
  readonly [K in ChangeKind]:
    ConfigScreen | ((change: Extract<Change, { kind: K }>) => ConfigScreen);
} = {
  availability: S.hours,
  near_visits: S.hours,
  service: S.services,
  service_add: S.services,
  service_detail: S.services,
  time_off: S.timeOff,
  date_hours: S.timeOff,
  on_request: ({ date }) => (date === null ? S.hours : S.timeOff),
  faq_add: S.knowledge,
  faq_edit: S.knowledge,
  profile: ({ field }) => (field === ProfileField.name ? S.business : S.payments),
  place: S.address,
  place_add: S.address,
  tone: S.tone,
  setting: ({ key }) => SETTING_SCREEN[key],
  feature: ({ feature }) => FEATURE_SCREEN[feature],
  message: S.autoMessages,
  playbook_add: S.playbook,
  discount_add: S.discounts,
  package_add: S.packages,
  client_mark: S.customers,
  client_edit: S.customers,
  client_package: S.customers,
  client_session: S.customers,
  remove: ({ what }) => REMOVED_FROM[what],
};

export function changeLink(change: Change, { clients }: Pick<ConfigState, 'clients'>): ScreenLink {
  // A mark is one of many; any other change is about one person, whose file shows it (H-286).
  if (isClientChange(change) && change.kind !== ChangeKind.clientMark) {
    const client = clients.find(({ id }) => id === change.contactId);
    const label = client ? `Ficha de ${clientLabel(client)}` : SCREEN_LINK.customers.label;
    return { label, to: `${SCREEN_LINK.customers.to}/${change.contactId}` };
  }
  // The table is typed kind by kind; the lookup cannot be.
  const screen = SCREEN_OF[change.kind] as ConfigScreen | ((change: Change) => ConfigScreen);
  return SCREEN_LINK[screen instanceof Function ? screen(change) : screen];
}
