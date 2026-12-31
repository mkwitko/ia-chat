import {
  officialKey,
  parsePlaybook,
  type AgendaExceptions,
  type ConfigState,
  type ProfessionalAgenda,
} from '@app/core';
import type { ApiCaller } from './caller.ts';
import { talkOf } from './state-talk.ts';
import { PATH, type Fetched, type Path, type TimeOff } from './fetched.ts';

// H-277: the whole account as the settings chat sees it, read through the GET routes the screens
// use (same permission, same tenant), all at once.

const TODAY_LOCALE = 'en-CA'; // yields YYYY-MM-DD
const OWNER_LOCALE = 'pt-BR';

/** Today on the clinic's wall clock. */
export const todayIn = (timezone: string, now: Date): string =>
  new Intl.DateTimeFormat(TODAY_LOCALE, { timeZone: timezone }).format(now);

function timeOffText({ startsAt, endsAt, reason }: TimeOff, timezone: string): string {
  const format = new Intl.DateTimeFormat(OWNER_LOCALE, {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const period = `${format.format(new Date(startsAt))} até ${format.format(new Date(endsAt))}`;
  return reason ? `${period} (${reason})` : period;
}

/** Hours and exceptions of each professional; the first one's hours are already at hand. */
function agendasOf(caller: ApiCaller, professionals: { id: string; name: string }[]) {
  return Promise.all(
    professionals.map(async ({ id, name }): Promise<ProfessionalAgenda> => {
      const [hours, exceptions, { serviceIds }] = (await Promise.all([
        caller.get(`/api/availability?professionalId=${id}`),
        caller.get(`/api/availability/exceptions?professionalId=${id}`),
        caller.get(`/api/professionals/${id}/services`),
      ])) as [Fetched['availability'], AgendaExceptions, { serviceIds: string[] }];
      const { weekdays, dates, overrides } = exceptions;
      return {
        id,
        name,
        serviceIds,
        rules: hours.rules,
        exceptions: { weekdays, dates, overrides },
      };
    }),
  );
}

type Read = <P extends Path>(path: P) => Promise<Fetched[P]>;

async function businessOf(read: Read) {
  const [services, knowledge, profile, location, places, tone, discounts, people] =
    await Promise.all([
      read('services'),
      read('knowledge'),
      read('profile'),
      read('location'),
      read('locations'),
      read('tone'),
      read('discounts'),
      read('clients'),
    ]);
  const { name, cancelNoticeMinutes } = profile;
  return {
    services: services.services,
    knowledge: knowledge.items,
    unanswered: knowledge.unanswered.map((one) => ({ ...one, id: one.ids[0] ?? '' })),
    profile: { name, cancelNoticeMinutes, businessProfile: profile.profile },
    place: location.location,
    places: places.locations,
    tone,
    discounts: discounts.discounts,
    clients: people.clients,
  };
}

async function agendaOf(caller: ApiCaller, read: Read, now: Date) {
  const [availability, timeOffs, { professionals }, { visits, waitlist }] = await Promise.all([
    read('availability'),
    read('timeOffs'),
    read('professionals'),
    read('visits'),
  ]);
  const { timezone, rules, nightlySummaryMinute, dailySummaryMinute } = availability;
  return {
    today: todayIn(timezone, now),
    timezone,
    visits,
    waitlist,
    rules,
    nearVisits: availability.offerNearVisits,
    agenda: {
      slotStep: availability.slotStartStepMinutes,
      nightlySummaryMinute,
      dailySummaryMinute,
    },
    timeOffs: timeOffs.timeOffs.map((one) => ({
      id: one.id,
      text: timeOffText(one, timezone),
      professionalId: one.professionalId,
    })),
    professionals: await agendasOf(caller, professionals),
  };
}

async function assistantOf(read: Read) {
  const [settings, playbook, preregistration, features] = await Promise.all([
    read('settings'),
    read('playbook'),
    read('preregistration'),
    read('features'),
  ]);
  const { autonomy, identityMode, assistantName, resumeAfterMinutes } = settings;
  return {
    assistant: { autonomy, identityMode, assistantName, resumeAfterMinutes },
    playbook: parsePlaybook(playbook.steps),
    preregistration: preregistration.fields,
    features: features.features,
  };
}

async function accountOf(read: Read) {
  const [{ specialty }, { enabled, trigger, questions }, reactivation, usage] = await Promise.all([
    read('onboarding'),
    read('anamnesis'),
    read('reactivation'),
    read('usage'),
  ]);
  return {
    specialty,
    anamnesis: { enabled, trigger, questions },
    reactivationDays: reactivation.inactiveDays ?? null,
    usageCapCents: usage.capCents,
  };
}

const officialTexts = ({ available, messages }: Fetched['official']) =>
  (available ? messages : []).map(({ kind, custom, currentText, defaultText }) => ({
    key: officialKey(kind),
    custom: custom ? currentText : null,
    defaultText,
  }));

async function messagesOf(read: Read): Promise<ConfigState['messages']> {
  const [switches, reminders, report, auto, returnAlert, review, lead, recovery, official] =
    await Promise.all([
      read('switches'),
      read('reminders'),
      read('weeklyReport'),
      read('autoMessages'),
      read('returnAlert'),
      read('reviewRequest'),
      read('leadFollowUp'),
      read('recovery'),
      read('official'),
    ]);
  const { days, text, defaultText } = lead;
  return {
    confirmationOn: switches.confirmation,
    remindersOn: switches.reminders,
    noticesOn: switches.notices,
    reminderOffsets: reminders.offsetsMinutes,
    weeklyReport: report.enabled,
    returnAfterDays: returnAlert.days,
    reviewDelayHours: review.delayHours,
    leadFollowUp: { days, text, defaultText },
    texts: [
      ...auto.messages.map((one) => ({
        key: one.kind,
        custom: one.custom,
        defaultText: one.defaultText,
      })),
      ...officialTexts(official),
      { key: 'lead', custom: text, defaultText },
      ...recovery.reasons.map((one) => ({
        key: `recovery_${one.reason}` as const,
        custom: one.text,
        defaultText: one.defaultText,
      })),
    ],
  };
}

export async function loadConfigState(caller: ApiCaller, now: Date): Promise<ConfigState> {
  const read: Read = async (path) => (await caller.get(PATH[path])) as Fetched[typeof path];
  const [business, agenda, assistant, account, talk, messages] = await Promise.all([
    businessOf(read),
    agendaOf(caller, read, now),
    assistantOf(read),
    accountOf(read),
    talkOf(read),
    messagesOf(read),
  ]);
  return { ...business, ...agenda, ...assistant, ...account, ...talk, messages };
}
