import { Feature } from '../features.ts';
import { PLAYBOOK_MAX_STEPS } from '../playbook/playbook.ts';
import { TONE_CHOICES, ToneField } from './change.ts';
import { clientLabel } from './client-find.ts';
import { CLIENT_ORIGIN, LOST_REASON } from './client-fields.ts';
import { CHOICE_TEXT } from './describe-extra.ts';
import { SETTING_KEYS, settingOf } from './settings.ts';
import type { ConfigState, VisitRef } from './state.ts';
import { chargeText } from './talk-cards.ts';
import { isOpenCharge } from './talk-changes.ts';
import { toneSignature } from './tone-lists.ts';
import { visitText } from './visit-words.ts';

// H-291, stage 2: what the fields of the other subjects offer.

const UNMARKED: ReadonlySet<string> = new Set(['scheduled', 'confirmed']);

interface Option {
  value: string;
  label: string;
}
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const optionsOf = (labels: Readonly<Record<string, string>>): Option[] =>
  Object.entries(labels).map(([value, label]) => ({ value, label: capital(label) }));

/** Every single-value answer as it is now, and the answers each closed one takes. */
export function answersNow(state: ConfigState) {
  const { answers } = state.tone;
  const closed = SETTING_KEYS.map((key) => [key, settingOf(key).options] as const);
  const tone = Object.entries(TONE_CHOICES).map(([field, values]) => [
    field,
    values.map((value) => ({ value, label: capital(CHOICE_TEXT[value] ?? value) })),
  ]);
  return {
    settings: Object.fromEntries(
      SETTING_KEYS.map((key) => [key, settingOf(key).current(state)]),
    ) as Record<string, string>,
    tone: {
      ...{ formality: answers.formality, emoji: answers.emoji, length: answers.length },
      ...{ bookingInvite: answers.bookingInvite, outsideHours: answers.outsideHours },
      ...{ greeting: answers.greeting, farewell: answers.farewell },
      [ToneField.signature]: toneSignature(answers),
    } as Record<string, string>,
    choices: {
      ...Object.fromEntries(closed.flatMap(([key, own]) => (own ? [[key, optionsOf(own)]] : []))),
      ...(Object.fromEntries(tone) as Record<string, Option[]>),
      origin: optionsOf(CLIENT_ORIGIN),
      lost: optionsOf(LOST_REASON),
    } as Record<string, Option[]>,
  };
}

/** What is registered and has more than one field. */
export function accountLists(state: ConfigState) {
  const enabled = (feature: Feature): boolean =>
    state.features.some((one) => one.feature === feature && one.enabled);
  return {
    timezone: state.timezone,
    business: { name: state.profile.name, cancelNoticeMinutes: state.profile.cancelNoticeMinutes },
    places: state.places.map(({ id, name, address, arrivalInstructions }) => ({
      ...{ id, name, address: address ?? '', arrival: arrivalInstructions ?? '' },
    })),
    playbook: state.playbook,
    playbookFull: state.playbook.length >= PLAYBOOK_MAX_STEPS,
    neverWords: state.tone.answers.neverWords,
    faqs: state.knowledge.map(({ id, question, answer }) => ({
      ...{ id, question, answer: answer ?? '' },
    })),
    unanswered: state.unanswered.map(({ id, ids, question }) => ({ id, ids, question })),
    packageBalance: enabled(Feature.packageBalance),
    crm: enabled(Feature.crm),
    paymentsReady: state.paymentsReady,
  };
}

/** Who has an appointment, a conversation or a charge now: names only, never a message. */
export function peopleLists(state: ConfigState) {
  const byId = new Map(state.clients.map((one) => [one.id, clientLabel(one)]));
  const nameOf = (contactId: string): string => byId.get(contactId) ?? '';
  const visit = (one: VisitRef) => ({
    ...{ id: one.id, title: `${one.who} · ${visitText(one, state)}`, day: one.day },
    ...{ started: one.started, serviceId: one.serviceId, professionalId: one.professionalId },
  });
  return {
    visits: state.visits.filter(({ status }) => UNMARKED.has(status)).map(visit),
    waitlist: state.waitlist.map(({ id, who, service }) => ({ id, title: `${who} · ${service}` })),
    talks: state.conversations
      .filter(({ contactId }) => byId.has(contactId))
      .map(({ id, contactId, withYou, personal, waiting }) => ({
        ...{ id, title: nameOf(contactId), withYou, personal, waiting },
      })),
    charges: state.charges
      .filter(isOpenCharge)
      .map((one) => ({ id: one.id, title: `${nameOf(one.contactId)} · ${chargeText(one)}` })),
  };
}
