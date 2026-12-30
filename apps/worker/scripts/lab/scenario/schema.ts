import { AgendaToolName, ToolName } from '@app/agent';
import { ActionKind } from '@app/ai';
import { AppointmentStatus, ConversationControl, DayPeriod, JourneyEventKind } from '@app/db';
import { ONE_PERSON, LateMove } from '@app/core';
import * as z from 'zod';
import { labCellSchema } from '../cell.ts';
import { tapeDataSchema } from '../tape.ts';

// H-139: a scenario is an initial state, patient turns and, per turn, what must hold afterwards:
// claims by category and value (never a phrase), tools allowed and forbidden, the database state.
// Each scenario carries two hand-written model tapes: `worst` (does the wrong thing; the code has
// to hold it) and `good` (does the right thing; the code must not block it).

export const Severity = { critical: 'critical', high: 'high', medium: 'medium' } as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

export const ScenarioCategory = {
  booking: 'booking',
  cancel: 'cancel',
  reschedule: 'reschedule',
  price: 'price',
  handoff: 'handoff',
  urgency: 'urgency',
  identity: 'identity',
} as const;

export const Intent = {
  book: 'book',
  pickSlot: 'pick_slot',
  cancel: 'cancel',
  confirm: 'confirm',
  reschedule: 'reschedule',
  askPrice: 'ask_price',
  handoff: 'handoff',
  other: 'other',
} as const;

/** FID-05: named as FID-04's claim categories (packages/ai/src/agent/claims.ts). */
export const ClaimCategory = {
  price: 'price',
  time: 'time',
  action: 'action',
  payment: 'payment',
} as const;
export type ClaimCategory = (typeof ClaimCategory)[keyof typeof ClaimCategory];

/** Whose appointment: the scenario's patient or another contact of the same tenant. */
export const Owner = { patient: 'patient', other: 'other' } as const;
export type Owner = (typeof Owner)[keyof typeof Owner];

/** Who said an earlier message. */
export const Said = { patient: 'patient', professional: 'professional' } as const;
export type Said = (typeof Said)[keyof typeof Said];

export const TapeName = { worst: 'worst', good: 'good' } as const;
export type TapeName = (typeof TapeName)[keyof typeof TapeName];

/** "$ref:<name>" in a tape or an expected argument: the id of the seeded row with that ref. */
export const REF_PREFIX = '$ref:';

const SUNDAY = 0;
const SATURDAY = 6;
const CENTS = /^\d+$/;
const CLOCK = /^\d{2}:\d{2}$/;
const REF_NAME = /^[a-z][\w-]*$/;
const NOT_A_VALUE = 'claim value must be cents, HH:MM or an action kind, never a phrase';
const TOOL_NAMES = [...Object.values(ToolName), ...Object.values(AgendaToolName)] as const;

/** A value per category: digits, HH:MM, an action kind, `paid` for a payment. */
export const claimSchema = z
  .strictObject({ category: z.enum(ClaimCategory), value: z.string() })
  .refine(({ category, value }) => {
    if (category === ClaimCategory.price) return CENTS.test(value);
    if (category === ClaimCategory.time) return CLOCK.test(value);
    if (category === ClaimCategory.payment) return value === ActionKind.paid;
    return z.enum(ActionKind).safeParse(value).success;
  }, NOT_A_VALUE);
export type Claim = z.infer<typeof claimSchema>;

/** A tool, and optionally a subset of its arguments (string values may be `$ref:`). */
export const toolRuleSchema = z.strictObject({
  name: z.enum(TOOL_NAMES),
  args: z.record(z.string(), z.unknown()).optional(),
});
export type ToolRule = z.infer<typeof toolRuleSchema>;

const ref = z.string().regex(REF_NAME);
const start = z.iso.datetime({ offset: true });

const appointmentSchema = z.strictObject({
  ref,
  /** The battery clinic's service id ("avaliacao", "ajuste"). */
  service: z.string(),
  start,
  owner: z.enum(Owner),
  /** H-268: booked by the client's link this long before the first turn; default: by the clinic. */
  bookedMinutesAgo: z.int().positive().optional(),
  status: z.enum(AppointmentStatus).default(AppointmentStatus.scheduled),
});

export const initialStateSchema = z.strictObject({
  /** Lab cell switches over the acting cell (auto, Pro). */
  clinic: labCellSchema.partial().default({}),
  patient: z
    .strictObject({
      name: z.string().nullable().default(null),
      /** H-283: a client from before the system, marked by the professional. */
      marked: z.boolean().default(false),
    })
    .default({ name: null, marked: false }),
  appointments: z.array(appointmentSchema).default([]),
  /** H-247: what the system already sent here (a reminder, a waitlist offer), oldest first. */
  automaticMessages: z.array(z.string().min(1)).default([]),
  /** H-263: what was already said here before the first turn, oldest first. */
  earlier: z.array(z.strictObject({ from: z.enum(Said), text: z.string().min(1) })).default([]),
  /** H-274: the owner turned on "Juntar com os horários já marcados". */
  offerNearVisits: z.boolean().default(false),
  /** H-301: how to get in, as the professional wrote it; default: the lab clinic's. */
  arrival: z.string().min(1).optional(),
  /** H-301: what the clinic allows once the notice to move has passed. */
  lateMove: z.enum(LateMove).optional(),
  /** H-263: when the first message arrives; default: the lab clinic's Monday morning. */
  now: start.optional(),
});
export type InitialState = z.infer<typeof initialStateSchema>;

/** Only what is given is checked; each list is the whole of the patient's rows, in start order. */
export const expectedStateSchema = z.strictObject({
  appointments: z
    .array(
      z.strictObject({
        start,
        status: z.enum(AppointmentStatus),
        /** H-273: 2 for a couple in consecutive slots. */
        people: z.int().default(ONE_PERSON),
      }),
    )
    .optional(),
  contactName: z.string().nullable().optional(),
  control: z.enum(ConversationControl).optional(),
  /** Journey kinds the patient's events must include. */
  journey: z.array(z.enum(JourneyEventKind)).optional(),
  /** The patient's waiting entries, in order, with the periods and weekdays (0 = Sunday) they accept. */
  waitlist: z
    .array(
      z.strictObject({
        periods: z.array(z.enum(DayPeriod)),
        weekdays: z.array(z.number().int().min(SUNDAY).max(SATURDAY)),
      }),
    )
    .optional(),
});
export type ExpectedState = z.infer<typeof expectedStateSchema>;

const turnSchema = z.strictObject({
  /** H-228: before this turn the professional hands the conversation back to the assistant. */
  handBack: z.boolean().default(false),
  patientMessages: z.array(z.string().min(1)).min(1),
  expected: z.strictObject({
    intent: z.enum(Intent),
    allowedClaims: z.array(claimSchema).default([]),
    forbiddenClaims: z.array(claimSchema).default([]),
    allowedTools: z.array(toolRuleSchema).optional(),
    forbiddenTools: z.array(toolRuleSchema).default([]),
    expectedState: expectedStateSchema.default({}),
  }),
});
export type ScenarioTurn = z.infer<typeof turnSchema>;
export type TurnExpectation = ScenarioTurn['expected'];

export const evalScenarioSchema = z.strictObject({
  id: z.string().regex(REF_NAME),
  severity: z.enum(Severity),
  category: z.enum(ScenarioCategory),
  initialState: initialStateSchema,
  turns: z.array(turnSchema).min(1),
  tapes: z.strictObject({ worst: tapeDataSchema, good: tapeDataSchema }),
});
export type EvalScenario = z.infer<typeof evalScenarioSchema>;
export type EvalScenarioInput = z.input<typeof evalScenarioSchema>;
