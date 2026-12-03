import { Route } from '@/routes';
import { offsetLabel } from '../account-settings/reminder-presets';
import type { RemindersView } from '../account-settings/reminders-api';
import { FeatureKey, type FeatureState } from '../features/features-api';
import { AutomationCopy as Copy } from './automation-copy';
import type { LeadFollowUpView, ReviewRequestView } from './growth-api';

/** Which detail the hub opens in place (`?editar=`), for the two configured here. */
export const EDIT_PARAM = 'editar';
export const EditTarget = { followUp: 'retomar', review: 'avaliacao' } as const;
export type EditTarget = (typeof EditTarget)[keyof typeof EditTarget];

export const Automation = {
  confirmation: 'confirmation',
  reminders: 'reminders',
  followUp: 'followUp',
  noShow: 'noShow',
  review: 'review',
  depositExpired: 'depositExpired',
  waitlist: 'waitlist',
  reactivation: 'reactivation',
} as const;
export type Automation = (typeof Automation)[keyof typeof Automation];

/** How the card is turned on: always, a switch here, a state set elsewhere, or not in the plan. */
export const ControlKind = {
  always: 'always',
  switch: 'switch',
  status: 'status',
  locked: 'locked',
} as const;

export type Control =
  | { kind: typeof ControlKind.always }
  | { kind: typeof ControlKind.switch; feature: FeatureState }
  | { kind: typeof ControlKind.status; on: boolean }
  | { kind: typeof ControlKind.locked; plan: string };

export interface AutomationCard {
  key: Automation;
  title: string;
  when: string;
  preview: string;
  control: Control;
  /** Something missing before anything goes out. */
  warning?: string;
  /** `?editar=` for the forms on this screen, else the screen where it is set up. */
  edit?: string;
}

export interface HubData {
  features: readonly FeatureState[];
  followUp: LeadFollowUpView;
  review: ReviewRequestView;
  reminders: RemindersView;
}

const editHere = (target: EditTarget) => `?${new URLSearchParams({ [EDIT_PARAM]: target })}`;

/** A plan feature: locked outside the plan, else a switch (or only its state, set elsewhere). */
function featureControl(state: FeatureState | undefined, switchHere: boolean): Control {
  if (!state?.included) return { kind: ControlKind.locked, plan: state?.plan ?? '' };
  return switchHere
    ? { kind: ControlKind.switch, feature: state }
    : { kind: ControlKind.status, on: state.enabled };
}

type Find = (key: FeatureKey) => FeatureState | undefined;
const items = Copy.items;

function appointmentCards({ reminders }: HubData): AutomationCard[] {
  return [
    {
      key: Automation.confirmation,
      title: items.confirmation.title,
      when: items.confirmation.when,
      preview: reminders.preview.confirmation,
      control: { kind: ControlKind.always },
      edit: Route.accountNotifications,
    },
    {
      key: Automation.reminders,
      title: items.reminders.title,
      when: items.reminders.when(reminders.offsetsMinutes.map(offsetLabel)),
      preview: reminders.preview.first,
      control: { kind: ControlKind.status, on: reminders.offsetsMinutes.length > 0 },
      edit: Route.accountNotifications,
    },
  ];
}

function growthCards({ followUp, review }: HubData, feature: Find): AutomationCard[] {
  return [
    {
      key: Automation.followUp,
      title: items.followUp.title,
      when: items.followUp.when(followUp.days),
      preview: followUp.text ?? followUp.defaultText,
      control: featureControl(feature(FeatureKey.leadFollowUp), true),
      ...(followUp.text === null && { warning: Copy.needsApproval }),
      edit: editHere(EditTarget.followUp),
    },
    {
      key: Automation.noShow,
      title: items.noShow.title,
      when: items.noShow.when,
      preview: Copy.preview.noShow,
      control: featureControl(feature(FeatureKey.noShowFollowUp), true),
    },
    {
      key: Automation.review,
      title: items.review.title,
      when: items.review.when(review.delayHours),
      preview: Copy.preview.review(review.reviewLink ?? Copy.preview.reviewLink),
      control: featureControl(feature(FeatureKey.reviewRequest), true),
      ...(review.reviewLink === null && { warning: Copy.needsLink }),
      edit: editHere(EditTarget.review),
    },
  ];
}

function slotCards(feature: Find): AutomationCard[] {
  return [
    {
      key: Automation.depositExpired,
      title: items.depositExpired.title,
      when: items.depositExpired.when,
      preview: Copy.preview.depositExpired,
      // Its switch turns the whole deposit off, so it stays on the deposit screen.
      control: featureControl(feature(FeatureKey.pixDeposit), false),
      edit: Route.depositSettings,
    },
    {
      key: Automation.waitlist,
      title: items.waitlist.title,
      when: items.waitlist.when,
      preview: Copy.preview.waitlist,
      control: featureControl(feature(FeatureKey.waitlist), true),
    },
    {
      key: Automation.reactivation,
      title: items.reactivation.title,
      when: items.reactivation.when,
      preview: Copy.preview.reactivation,
      control: featureControl(feature(FeatureKey.reactivation), true),
      edit: Route.reactivation,
    },
  ];
}

/** Every automatic message, in the order a client meets them. */
export function automationCards(data: HubData): AutomationCard[] {
  const feature: Find = (key) => data.features.find((state) => state.feature === key);
  return [...appointmentCards(data), ...growthCards(data, feature), ...slotCards(feature)];
}
