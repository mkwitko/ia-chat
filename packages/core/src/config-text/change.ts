import * as z from 'zod';
import { agendaChanges, BUSINESS_CHANGES } from './change-account.ts';
import { CLIENT_CHANGES } from './change-client.ts';
import { TALK_CHANGES } from './change-talk.ts';
import { VISIT_CHANGES } from './change-visit.ts';
import {
  BookingInvite,
  EmojiUse,
  Formality,
  OutsideHours,
  ReplyLength,
  TONE_LIMITS,
} from '../tone/tone.ts';

// Research 09 #21 (H-109), "Configurar falando": the typed changes a sentence of the owner can
// become. This is the contract between the proposal, the panel and "Aplicar"; applying runs the
// same routes as the normal forms (apps/api/src/config-text), so nothing here writes.

export const ChangeKind = {
  availability: 'availability',
  service: 'service',
  timeOff: 'time_off',
  faqAdd: 'faq_add',
  faqEdit: 'faq_edit',
  profile: 'profile',
  // H-276, the settings chat.
  serviceAdd: 'service_add',
  place: 'place',
  nearVisits: 'near_visits',
  tone: 'tone',
  // H-277, the complete chat.
  setting: 'setting',
  feature: 'feature',
  message: 'message',
  playbookAdd: 'playbook_add',
  serviceDetail: 'service_detail',
  discountAdd: 'discount_add',
  packageAdd: 'package_add',
  placeAdd: 'place_add',
  dateHours: 'date_hours',
  onRequest: 'on_request',
  remove: 'remove',
  // H-288: a field of something already registered, and who performs each service.
  edit: 'edit',
  whoDoes: 'who_does',
  // H-284: "Já é meu cliente", one change per client.
  clientMark: 'client_mark',
  // H-286: the rest of a client's file.
  clientEdit: 'client_edit',
  clientPackage: 'client_package',
  clientSession: 'client_session',
  // H-287: the agenda.
  visitBook: 'visit_book',
  visitMove: 'visit_move',
  visitCancel: 'visit_cancel',
  visitMark: 'visit_mark',
  waitlistLeave: 'waitlist_leave',
  // H-289: conversations and charges.
  talkReply: 'talk_reply',
  talkTake: 'talk_take',
  talkReturn: 'talk_return',
  chargeAdd: 'charge_add',
  chargeCancel: 'charge_cancel',
} as const;
export type ChangeKind = (typeof ChangeKind)[keyof typeof ChangeKind];

/** The business-profile fields a sentence may change; the rest of the profile stays on its screen. */
export const ProfileField = { name: 'name', cancelNoticeMinutes: 'cancel_notice_minutes' } as const;
export type ProfileField = (typeof ProfileField)[keyof typeof ProfileField];

export const PlaceField = { address: 'address', arrival: 'arrival' } as const;
export type PlaceField = (typeof PlaceField)[keyof typeof PlaceField];

/** The tone answers the chat may change. */
export const ToneField = {
  formality: 'formality',
  emoji: 'emoji',
  length: 'length',
  bookingInvite: 'bookingInvite',
  greeting: 'greeting',
  farewell: 'farewell',
  neverWord: 'neverWord',
  outsideHours: 'outsideHours',
  /** The name at the end of each message; `none` stops signing. */
  signature: 'signature',
  /** H-288: something the owner always says, and a whole message in their own words. */
  expression: 'expression',
  example: 'example',
} as const;
export type ToneField = (typeof ToneField)[keyof typeof ToneField];

/** The values of the closed answers; the other fields are the owner's own words. */
export const TONE_CHOICES: Readonly<Partial<Record<ToneField, readonly string[]>>> = {
  [ToneField.formality]: Object.values(Formality),
  [ToneField.emoji]: Object.values(EmojiUse),
  [ToneField.length]: Object.values(ReplyLength),
  [ToneField.bookingInvite]: Object.values(BookingInvite),
  [ToneField.outsideHours]: Object.values(OutsideHours),
};
export const TONE_TEXT_LIMIT: Readonly<Partial<Record<ToneField, number>>> = {
  [ToneField.greeting]: TONE_LIMITS.short,
  [ToneField.farewell]: TONE_LIMITS.short,
  [ToneField.neverWord]: TONE_LIMITS.word,
  [ToneField.signature]: TONE_LIMITS.name,
  [ToneField.expression]: TONE_LIMITS.word,
  [ToneField.example]: TONE_LIMITS.example,
};

export const MAX_CHANGES = 10;
/** Changes about clients at once: each one is its own line of the card. */
export const MAX_CLIENTS = 30;
const LAST_WEEKDAY = 6;
const MAX_WINDOWS = 4;
const MAX_MINUTES = 600;
const MAX_QUESTION = 300;
const MAX_PENDING = 200;
const MAX_ANSWER = 2000;
const MAX_REASON = 120;
const MAX_NAME = 120;
const MAX_SERVICE_NAME = 80;
const MAX_ARRIVAL = 1000;
export const MAX_ADDRESS = 300;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const timeText = z.string().regex(TIME);
export const dayText = z.iso.date();
const window = z.object({ start: timeText, end: timeText }).strict();
/** Absent: the first professional, as on the screens. */
const professionalId = z.uuid().optional();

export const changeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal(ChangeKind.availability),
    weekday: z.int().min(0).max(LAST_WEEKDAY),
    /** The NEW windows of that weekday; empty closes the day. */
    windows: z.array(window).max(MAX_WINDOWS),
    professionalId,
  }),
  z.object({
    kind: z.literal(ChangeKind.service),
    serviceId: z.uuid(),
    priceCents: z.int().nonnegative().optional(),
    durationMinutes: z.int().positive().max(MAX_MINUTES).optional(),
  }),
  z.object({
    kind: z.literal(ChangeKind.timeOff),
    fromDay: dayText,
    /** Last day, included. */
    toDay: dayText,
    fromTime: timeText.optional(),
    toTime: timeText.optional(),
    reason: z.string().trim().max(MAX_REASON).optional(),
    professionalId,
  }),
  z.object({
    kind: z.literal(ChangeKind.faqAdd),
    question: z.string().trim().min(1).max(MAX_QUESTION),
    answer: z.string().trim().min(1).max(MAX_ANSWER),
    /** The clients' unanswered questions this one settles (H-285): they leave the list. */
    pendingIds: z.array(z.uuid()).min(1).max(MAX_PENDING).optional(),
  }),
  z.object({
    kind: z.literal(ChangeKind.faqEdit),
    knowledgeId: z.uuid(),
    answer: z.string().trim().min(1).max(MAX_ANSWER),
  }),
  z.object({
    kind: z.literal(ChangeKind.profile),
    field: z.enum(Object.values(ProfileField)),
    value: z.string().trim().min(1).max(MAX_NAME),
  }),
  z.object({
    kind: z.literal(ChangeKind.serviceAdd),
    name: z.string().trim().min(1).max(MAX_SERVICE_NAME),
    priceCents: z.int().nonnegative(),
    durationMinutes: z.int().positive().max(MAX_MINUTES),
  }),
  z.object({
    kind: z.literal(ChangeKind.place),
    field: z.enum(Object.values(PlaceField)),
    value: z.string().trim().min(1).max(MAX_ARRIVAL),
  }),
  z.object({ kind: z.literal(ChangeKind.nearVisits), enabled: z.boolean() }),
  z.object({
    kind: z.literal(ChangeKind.tone),
    field: z.enum(Object.values(ToneField)),
    value: z.string().trim().min(1).max(TONE_LIMITS.example),
  }),
  ...CLIENT_CHANGES,
  ...VISIT_CHANGES,
  ...TALK_CHANGES,
  ...BUSINESS_CHANGES,
  ...agendaChanges({ window, professionalId }),
]);
export type Change = z.infer<typeof changeSchema>;

export const applyBodySchema = z
  .object({
    changes: z
      .array(changeSchema)
      .min(1)
      .max(MAX_CHANGES + MAX_CLIENTS),
  })
  .strict();
