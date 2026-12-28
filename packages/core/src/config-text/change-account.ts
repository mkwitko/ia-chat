import * as z from 'zod';
import { Feature } from '../features.ts';
import { PLAYBOOK_MAX_STEP_CHARS } from '../playbook/playbook.ts';
import { packageSchema, PROFILE_LIMITS } from '../profile/business-profile.ts';
import { SERVICE_DETAIL_MAX_CHARS, ServiceDetailKey } from '../profile/service-details.ts';
import { DiscountKind } from '../discounts.ts';
import { EDIT_KEYS } from './edits.ts';
import { MESSAGE_KEYS, OFFICIAL_KEYS } from './message-texts.ts';
import { SETTING_KEYS } from './settings.ts';

// H-277: the changes that make the settings chat complete, part of the union in change.ts.

export const ServiceDetail = {
  ...ServiceDetailKey,
  name: 'name',
  visibleToPatient: 'visibleToPatient',
} as const;
export type ServiceDetail = (typeof ServiceDetail)[keyof typeof ServiceDetail];

/** What the chat may take away; by id, or by its exact text where there is none. */
export const Removable = {
  service: 'service',
  faq: 'faq',
  timeOff: 'time_off',
  discount: 'discount',
  place: 'place',
  package: 'package',
  playbookStep: 'playbook_step',
  neverWord: 'never_word',
  toneExample: 'tone_example',
  toneExpression: 'tone_expression',
  dateHours: 'date_hours',
  /** A client's question the owner does not want to answer (H-285). */
  unanswered: 'unanswered',
} as const;
export type Removable = (typeof Removable)[keyof typeof Removable];

const LAST_WEEKDAY = 6;
const MAX_WINDOWS = 4;
const MAX_CONDITION = 120;
const MAX_PLACE_NAME = 80;
const MAX_PLACE_ADDRESS = 300;
const MAX_TARGET = 500;
const MAX_EDIT = 1000;

const LINE = z.string().trim();
const date = z.iso.date();

/** The business: single settings, features, messages, services, prices and places. */
export const BUSINESS_CHANGES = [
  z.object({
    kind: z.literal('setting'),
    key: z.enum(SETTING_KEYS),
    value: LINE.max(PROFILE_LIMITS.welcome),
  }),
  z.object({ kind: z.literal('feature'), feature: z.enum(Feature), enabled: z.boolean() }),
  z.object({
    kind: z.literal('message'),
    key: z.enum([...MESSAGE_KEYS, ...OFFICIAL_KEYS]),
    text: LINE.max(PROFILE_LIMITS.welcome),
  }),
  z.object({
    kind: z.literal('playbook_add'),
    text: LINE.min(1).max(PLAYBOOK_MAX_STEP_CHARS),
  }),
  z.object({
    kind: z.literal('service_detail'),
    serviceId: z.uuid(),
    field: z.enum(ServiceDetail),
    value: LINE.max(SERVICE_DETAIL_MAX_CHARS),
  }),
  z.object({
    kind: z.literal('discount_add'),
    serviceId: z.uuid().nullable(),
    discount: z.enum(DiscountKind),
    /** Whole percent, or cents. */
    value: z.int().positive(),
    condition: LINE.max(MAX_CONDITION).nullable(),
  }),
  z.object({
    kind: z.literal('package_add'),
    ...packageSchema.pick({ name: true, priceCents: true, sessions: true }).shape,
  }),
  z.object({
    kind: z.literal('place_add'),
    name: LINE.min(1).max(MAX_PLACE_NAME),
    address: LINE.min(1).max(MAX_PLACE_ADDRESS),
  }),
  z.object({
    kind: z.literal('edit'),
    field: z.enum(EDIT_KEYS),
    /** The id, or the exact name or text where there is none. */
    target: LINE.min(1).max(MAX_TARGET),
    value: LINE.max(MAX_EDIT),
  }),
  z.object({
    kind: z.literal('who_does'),
    professionalId: z.uuid(),
    serviceId: z.uuid(),
    enabled: z.boolean(),
  }),
  z.object({
    kind: z.literal('remove'),
    what: z.enum(Removable),
    target: LINE.min(1).max(MAX_TARGET),
  }),
] as const;

interface Shared<W extends z.ZodType, P extends z.ZodType> {
  window: W;
  professionalId: P;
}

/** The agenda outside the weekly hours. */
export const agendaChanges = <W extends z.ZodType, P extends z.ZodType>(shared: Shared<W, P>) =>
  [
    z.object({
      kind: z.literal('date_hours'),
      date,
      windows: z.array(shared.window).min(1).max(MAX_WINDOWS),
      professionalId: shared.professionalId,
    }),
    z.object({
      kind: z.literal('on_request'),
      weekday: z.int().min(0).max(LAST_WEEKDAY).nullable(),
      date: date.nullable(),
      enabled: z.boolean(),
      professionalId: shared.professionalId,
    }),
  ] as const;
