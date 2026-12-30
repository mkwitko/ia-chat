import { Route } from '@/routes';
import { offsetLabel } from '../account-settings/reminder-presets';
import type { RemindersView } from '../account-settings/reminders-api';
import { Trigger, type AnamnesisView } from '../assistant/anamnesis-api';
import { FeatureKey, type FeatureState } from '../features/features-api';
import { AutomationCopy as Copy } from './automation-copy';
import { editHere, messagePage, textPreview } from './auto-card-text';
import type { AutoKind, AutoMessagesView } from './auto-messages-api';
import { EditTarget } from './edit-target';
import type { MessageSwitches } from './message-switches-api';
import type { TemplatesView } from './template-api';
import { REACTIVATION, templatePreview } from './template-model';
import type { LeadFollowUpView, ReturnAlertView, ReviewRequestView } from './growth-api';

/** One row per message the client may get; a key with its own text is the server's `AutoKind`. */
export const Automation = {
  confirmation: 'confirmation',
  anamnesisLink: 'anamnesisLink',
  reminder: 'reminder',
  reminderNear: 'reminderNear',
  riskReminder: 'riskReminder',
  noShow: 'noShow',
  reviewRequest: 'reviewRequest',
  satisfaction: 'satisfaction',
  returnAlert: 'returnAlert',
  followUp: 'followUp',
  waitlistOffer: 'waitlistOffer',
  reactivation: 'reactivation',
} as const;
export type Automation = (typeof Automation)[keyof typeof Automation];

/** H-290: the switches that are not a feature of the plan. */
export const OwnSwitch = {
  confirmation: 'confirmation',
  reminders: 'reminders',
  anamnesis: 'anamnesis',
} as const;
export type OwnSwitch = (typeof OwnSwitch)[keyof typeof OwnSwitch];
export type SwitchKey = FeatureKey | OwnSwitch;

/** On or off, switched on the card (null = nothing to switch yet), or not in the plan. */
export const ControlKind = {
  status: 'status',
  locked: 'locked',
} as const;

export type Control =
  | { kind: typeof ControlKind.status; on: boolean; target: SwitchKey | null }
  | { kind: typeof ControlKind.locked; plan: string };

export interface AutomationCard {
  key: Automation;
  title: string;
  when: string;
  preview: string;
  control: Control;
  /** Something missing before anything goes out. */
  warning?: string;
  /** Where the row leads: the page of the message, or its own form. */
  to: string;
  /** Where the rest is set up (days, link, questions), besides the texts. */
  setup?: string;
}

export interface HubData {
  features: readonly FeatureState[];
  followUp: LeadFollowUpView;
  review: ReviewRequestView;
  returnAlert: ReturnAlertView;
  reminders: RemindersView;
  autoMessages: AutoMessagesView;
  switches: MessageSwitches;
  anamnesis: AnamnesisView;
  templates: TemplatesView;
}

/** A plan feature: locked outside the plan, else its state, switched on the card itself. */
function featureControl(state: FeatureState | undefined): Control {
  if (!state?.included) return { kind: ControlKind.locked, plan: state?.plan ?? '' };
  return { kind: ControlKind.status, on: state.enabled, target: state.feature };
}

type Find = (key: FeatureKey) => FeatureState | undefined;
const items = Copy.items;

const ownControl = (target: OwnSwitch, on: boolean): Control => ({
  kind: ControlKind.status,
  on,
  target,
});

/** The part every message with its own text shares. */
const textCard = (data: HubData, key: Automation & AutoKind) => ({
  key,
  preview: textPreview(data.autoMessages, key),
  to: messagePage(key),
});

/** H-81: without questions there is nothing to send, so the switch waits for them. */
function anamnesisCard(data: HubData): AutomationCard {
  const { enabled, trigger, questions } = data.anamnesis;
  const ready = Boolean(questions?.some((question) => question.enabled));
  const { title, when, onlyLink, needsQuestions } = items.anamnesisLink;
  return {
    ...textCard(data, Automation.anamnesisLink),
    title,
    when: trigger === Trigger.afterFirstBooking ? when : onlyLink,
    control: { kind: ControlKind.status, on: enabled, target: ready ? OwnSwitch.anamnesis : null },
    ...(!ready && { warning: needsQuestions }),
    setup: Route.assistantAnamnesis,
  };
}

export function bookingCards(data: HubData): AutomationCard[] {
  return [
    {
      ...textCard(data, Automation.confirmation),
      ...items.confirmation,
      control: ownControl(OwnSwitch.confirmation, data.switches.confirmation),
    },
    anamnesisCard(data),
  ];
}

/** One row per time chosen. The first asks for the answer; the ones after it share a shorter text. */
export function reminderCards(data: HubData, feature: Find): AutomationCard[] {
  const [first, ...later] = data.reminders.offsetsMinutes.map(offsetLabel);
  // One switch for all of them, on the group: the rows only show the state.
  const control: Control = {
    kind: ControlKind.status,
    on: data.switches.reminders,
    target: null,
  };
  const { reminder, reminderNear, riskReminder } = items;
  const chosen: AutomationCard[] = [];
  if (first)
    chosen.push({
      ...textCard(data, Automation.reminder),
      title: reminder.title(first),
      when: reminder.when,
      control,
    });
  if (later.length > 0)
    chosen.push({
      ...textCard(data, Automation.reminderNear),
      title: reminderNear.title(later),
      when: reminderNear.when,
      control,
    });
  const risk = {
    ...textCard(data, Automation.riskReminder),
    ...riskReminder,
    control: featureControl(feature(FeatureKey.noShowRiskReminder)),
  };
  return [...chosen, risk];
}

export function visitCards(data: HubData, feature: Find): AutomationCard[] {
  const { review, returnAlert } = data;
  return [
    {
      ...textCard(data, Automation.noShow),
      ...items.noShow,
      control: featureControl(feature(FeatureKey.noShowFollowUp)),
    },
    {
      ...textCard(data, Automation.reviewRequest),
      title: items.reviewRequest.title,
      when: items.reviewRequest.when(review.delayHours),
      control: featureControl(feature(FeatureKey.reviewRequest)),
      ...(review.reviewLink === null && { warning: Copy.needsLink }),
      setup: editHere(EditTarget.review),
    },
    {
      ...textCard(data, Automation.satisfaction),
      ...items.satisfaction,
      control: featureControl(feature(FeatureKey.satisfactionSurvey)),
    },
    {
      ...textCard(data, Automation.returnAlert),
      title: items.returnAlert.title,
      when: items.returnAlert.when(returnAlert.days),
      control: featureControl(feature(FeatureKey.returnAlert)),
      setup: editHere(EditTarget.returnAlert),
    },
  ];
}

/** Always a template of Meta's: there is no text for inside the 24 h. */
function reactivationCard({ templates }: HubData, feature: Find): AutomationCard {
  const template = templates.messages.find((one) => one.kind === REACTIVATION);
  return {
    key: Automation.reactivation,
    ...items.reactivation,
    preview: template ? templatePreview(template, templates.examples) : '',
    control: featureControl(feature(FeatureKey.reactivation)),
    to: messagePage(Automation.reactivation),
    setup: Route.reactivation,
  };
}

export function comeBackCards(data: HubData, feature: Find): AutomationCard[] {
  const { followUp } = data;
  return [
    {
      key: Automation.followUp,
      title: items.followUp.title,
      when: items.followUp.when(followUp.days),
      preview: followUp.text ?? followUp.defaultText,
      control: featureControl(feature(FeatureKey.leadFollowUp)),
      ...(followUp.text === null && { warning: Copy.needsApproval }),
      to: editHere(EditTarget.followUp),
    },
    {
      ...textCard(data, Automation.waitlistOffer),
      ...items.waitlistOffer,
      control: featureControl(feature(FeatureKey.waitlist)),
    },
    reactivationCard(data, feature),
  ];
}
