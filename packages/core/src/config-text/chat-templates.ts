import { Feature } from '../features.ts';
import { parseBusinessProfile } from '../profile/business-profile.ts';
import {
  AUTO_MESSAGE_PLACEHOLDERS,
  AutoMessageKind,
  autoTextProblem,
} from '../reminders/auto-messages.ts';
import { ChangeKind, type Change } from './change.ts';
import { changeLink } from './change-screen.ts';
import { describeChange } from './describe.ts';
import { FEATURE_LABEL } from './feature-labels.ts';
import { messageAccepts, messageNow, messageTitle, officialKind } from './message-texts.ts';
import { withOfficial } from './official-texts.ts';
import { discountText } from './removable.ts';
import { requestFor } from './requests.ts';
import { Switch } from './setting-kinds.ts';
import { settingOf, type SettingKey } from './settings.ts';
import type { ConfigState } from './state.ts';

// H-291: the ready-made templates of the settings chat. The form builds the typed change itself,
// so no model runs: this file says what the fields offer and turns the change into the card.

/** The features that are a message the assistant sends by itself. */
const MESSAGE_FEATURES = [
  Feature.leadFollowUp,
  Feature.noShowFollowUp,
  Feature.returnAlert,
  Feature.reviewRequest,
  Feature.satisfactionSurvey,
  Feature.waitlist,
  Feature.reactivation,
] as const;
const MESSAGE_SETTINGS = [
  'confirmationOn',
  'remindersOn',
  'anamnesis',
] as const satisfies readonly SettingKey[];
const TIMING_SETTINGS = [
  'reminders',
  'returnAfterDays',
  'reviewDelayHours',
] as const satisfies readonly SettingKey[];
const AUTO_KINDS = Object.values(AutoMessageKind);

function switches(state: ConfigState) {
  const settings = MESSAGE_SETTINGS.filter((key) => settingOf(key).ready?.(state) ?? true);
  const features = state.features.filter(
    ({ feature, included }) => included && MESSAGE_FEATURES.some((one) => one === feature),
  );
  return [
    ...settings.map((key) => {
      const { title, current } = settingOf(key);
      return { kind: ChangeKind.setting, key, title, on: current(state) === Switch.on };
    }),
    ...features.map(({ feature, enabled }) => {
      const title = FEATURE_LABEL[feature];
      return { kind: ChangeKind.feature, key: feature, title, on: enabled };
    }),
  ];
}

/** What the fields of the templates offer. No client, conversation or appointment in here. */
export function templateOptions(state: ConfigState) {
  return {
    today: state.today,
    services: state.services.map(({ id, name, durationMinutes, priceCents, visibleToPatient }) => ({
      ...{ id, name, durationMinutes, priceCents, visibleToPatient },
    })),
    packages: parseBusinessProfile(state.profile.businessProfile).packages.map(
      ({ name, priceCents }) => ({ name, priceCents }),
    ),
    discounts: state.discounts.map((rule) => ({
      ...{ id: rule.id, active: rule.active, title: discountText(rule, state) },
    })),
    professionals: state.professionals.map(({ id, name, rules, exceptions }) => ({
      ...{ id, name, rules, onRequest: exceptions.weekdays },
    })),
    timeOffs: state.timeOffs,
    switches: switches(state),
    texts: AUTO_KINDS.map((key) => ({
      ...{ key, title: messageTitle(key), text: messageNow(key, state) },
      placeholders: AUTO_MESSAGE_PLACEHOLDERS[key],
    })),
    settings: Object.fromEntries(
      TIMING_SETTINGS.map((key) => [key, settingOf(key).current(state)]),
    ) as Record<(typeof TIMING_SETTINGS)[number], string>,
  };
}
export type ChatTemplateOptions = ReturnType<typeof templateOptions>;

export const TemplateRefusal = { missing: 'target_missing', invalid: 'invalid' } as const;

function textRefusal({ key, text }: Extract<Change, { kind: 'message' }>): string | null {
  // An empty text goes back to the default.
  if (officialKind(key) || !text) return null;
  const kind = AUTO_KINDS.find((one) => one === key);
  if (kind) return autoTextProblem(kind, text);
  // Its own words back its own numbers: the owner typed the text itself.
  return messageAccepts(key as Parameters<typeof messageAccepts>[0], text, text)
    ? null
    : TemplateRefusal.invalid;
}

function refusalOf(change: Change, state: ConfigState): string | null {
  if (change.kind === ChangeKind.setting) {
    const { ready, accepts, show } = settingOf(change.key);
    const fits = (ready?.(state) ?? true) && accepts(change.value, show(change.value));
    return fits ? null : TemplateRefusal.invalid;
  }
  const refused = change.kind === ChangeKind.message ? textRefusal(change) : null;
  return refused ?? (requestFor(change, state) ? null : TemplateRefusal.missing);
}

/** The card of a filled template: only what really changes, or why it cannot be done. */
export function templateCard(changes: readonly Change[], state: ConfigState) {
  const reason = changes.map((one) => refusalOf(one, state)).find((one) => one !== null);
  if (reason) return { reason };
  const official = withOfficial(changes, state);
  const shown = official.changes
    .map((change) => ({
      change,
      ...describeChange(change, state),
      link: changeLink(change, state),
    }))
    .filter(({ before, after }) => before !== after);
  return { changes: shown, notes: shown.length > 0 ? official.notes : [] };
}
