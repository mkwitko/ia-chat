import { PLAYBOOK_MAX_STEPS } from '../playbook/playbook.ts';
import { AutoMessageKind, autoTextProblem } from '../reminders/auto-messages.ts';
import { ChangeKind, type Change } from './change.ts';
import { isClientChange, type ClientChange } from './change-client.ts';
import { isTalkChange, type TalkChange } from './change-talk.ts';
import { isVisitChange, type VisitChange } from './change-visit.ts';
import { clientFieldOf } from './client-fields.ts';
import { editDef } from './edits.ts';
import { messageAccepts, officialKind } from './message-texts.ts';
import { requestFor } from './requests.ts';
import { settingOf } from './settings.ts';
import type { ConfigState } from './state.ts';
import { toneFits } from './tone-lists.ts';

// H-291: why a filled template cannot become a card. The values are the owner's own words, so each
// one backs itself; what is left to check is the shape and that the target still exists.

export const TemplateRefusal = { missing: 'target_missing', invalid: 'invalid' } as const;
type Refusal = string | null;
type Of<K extends ChangeKind> = Extract<Change, { kind: K }>;

const AUTO_KINDS = Object.values(AutoMessageKind);
const unless = (fits: boolean, reason: string): Refusal => (fits ? null : reason);
const has = (list: readonly { id: string }[], id: string): Refusal =>
  unless(
    list.some((one) => one.id === id),
    TemplateRefusal.missing,
  );

function textRefusal({ key, text }: Of<'message'>): Refusal {
  // An empty text goes back to the default.
  if (officialKind(key) || !text) return null;
  const kind = AUTO_KINDS.find((one) => one === key);
  if (kind) return autoTextProblem(kind, text);
  const fits = messageAccepts(key as Parameters<typeof messageAccepts>[0], text, text);
  return unless(fits, TemplateRefusal.invalid);
}

function settingRefusal({ key, value }: Of<'setting'>, state: ConfigState): Refusal {
  const { ready, accepts, show } = settingOf(key);
  return unless((ready?.(state) ?? true) && accepts(value, show(value)), TemplateRefusal.invalid);
}

function editRefusal({ field, target, value }: Of<'edit'>, state: ConfigState): Refusal {
  const { accepts, label, show } = editDef(field);
  if (label(target, state) === undefined) return TemplateRefusal.missing;
  return unless(accepts(value, show(value)), TemplateRefusal.invalid);
}

function clientRefusal(change: ClientChange, state: ConfigState): Refusal {
  const client = state.clients.find((one) => one.id === change.contactId);
  if (!client) return TemplateRefusal.missing;
  if (change.kind !== ChangeKind.clientEdit) return null;
  const { feature, fit } = clientFieldOf(change.field);
  const on = !feature || state.features.some((one) => one.feature === feature && one.enabled);
  const fits = fit(change.value, { text: change.value, client }) !== null;
  return unless(on && fits, TemplateRefusal.invalid);
}

function visitRefusal(change: VisitChange, state: ConfigState): Refusal {
  if (change.kind === ChangeKind.waitlistLeave) return has(state.waitlist, change.entryId);
  if (change.kind !== ChangeKind.visitBook) return has(state.visits, change.appointmentId);
  const { patient, serviceId, professionalId } = change;
  const known = 'contactId' in patient ? has(state.clients, patient.contactId) : null;
  return known ?? has(state.services, serviceId) ?? has(state.professionals, professionalId);
}

function talkRefusal(change: TalkChange, state: ConfigState): Refusal {
  if ('conversationId' in change) return has(state.conversations, change.conversationId);
  if (change.kind === ChangeKind.chargeCancel) return has(state.charges, change.chargeId);
  return (
    has(state.clients, change.contactId) ?? unless(state.paymentsReady, TemplateRefusal.invalid)
  );
}

function accountRefusal(change: Change, state: ConfigState): Refusal {
  switch (change.kind) {
    case ChangeKind.setting:
      return settingRefusal(change, state);
    case ChangeKind.edit:
      return editRefusal(change, state);
    case ChangeKind.message:
      return textRefusal(change);
    case ChangeKind.tone:
      return unless(toneFits(change.field, change.value, state.tone), TemplateRefusal.invalid);
    case ChangeKind.playbookAdd:
      return unless(state.playbook.length < PLAYBOOK_MAX_STEPS, TemplateRefusal.invalid);
    default:
      return null;
  }
}

function ownRefusal(change: Change, state: ConfigState): Refusal {
  if (isClientChange(change)) return clientRefusal(change, state);
  if (isVisitChange(change)) return visitRefusal(change, state);
  if (isTalkChange(change)) return talkRefusal(change, state);
  return accountRefusal(change, state);
}

export const templateRefusal = (change: Change, state: ConfigState): Refusal =>
  ownRefusal(change, state) ?? (requestFor(change, state) ? null : TemplateRefusal.missing);
