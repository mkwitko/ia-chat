import {
  ActionKind,
  centsIn,
  conditionalPrices,
  datedSlotsIn,
  EvidenceKind,
  EvidenceSource,
  Identity,
  patientCentsIn,
  patientTimesIn,
  patientValues,
  timesIn,
  usableValues,
  type AgentProfile,
  type Evidence,
  type EvidenceScope,
  type LastExchange,
  type Ledger,
  type ReplyRules,
  type ToolFacts,
} from '@app/ai';
import type { AgentInput } from './input.ts';

// FID-04 (H-143): the turn's evidence ledger, in memory, from what the turn already holds (no
// new query): catalog, profile, agenda state, earlier replies, tool facts, the patient's words.
// The validation reads its rules only from usable evidence (authority, scope, validity).

const ASSISTANT_ROLE = 'assistant';
const USER_ROLE = 'user';
const LINE_JOIN = '\n';
const ID_JOIN = ':';
const PERIOD_PREFIX = 'period=';
const WEEKDAY_PREFIX = 'weekday=';
const CLINIC: EvidenceScope = {};

const { price, time, slot, appointment, action, payment, link, discount, name } = EvidenceKind;
const { catalog, profile, state, history, tool, patient, contactFacts } = EvidenceSource;

type Entry = [EvidenceKind, EvidenceSource, readonly (string | number)[], EvidenceScope];

export interface LedgerOptions {
  facts: ToolFacts;
  conversationId?: string | undefined;
  now?: Date;
}

export interface TurnLedger extends Ledger {
  facts: ToolFacts;
}

export function buildLedger(input: AgentInput, options: LedgerOptions): TurnLedger {
  const now = options.now ?? new Date();
  const own: EvidenceScope = { conversationId: options.conversationId };
  const entries = [...turnEntries(input, own), ...toolEntries(options.facts, own)];
  const ledger = entries.flatMap(([kind, source, values, scope]) =>
    values.map((value, index): Evidence => ({
      id: [kind, source, index].join(ID_JOIN),
      kind,
      source,
      scope,
      value: String(value),
      observedAt: now,
    })),
  );
  return { ledger, ctx: { conversationId: options.conversationId, now }, facts: options.facts };
}

function turnEntries(input: AgentInput, own: EvidenceScope): Entry[] {
  const said = textOf(input, USER_ROLE);
  const prefs = input.state.preferences;
  return [
    [price, catalog, catalogCents(input.profile), CLINIC],
    [time, profile, profileTimes(input), CLINIC],
    [time, history, offeredTimes(input), own],
    [time, state, committedLines(input).flatMap(timesIn), own],
    [slot, state, committedLines(input).flatMap(datedSlotsIn), own],
    [slot, history, textOf(input, ASSISTANT_ROLE).flatMap(datedSlotsIn), own],
    [appointment, state, input.state.appointments.flatMap(timesIn), own],
    [name, state, knownNames(input), own],
    [time, patient, said.flatMap(patientTimesIn), own],
    [price, patient, said.flatMap(patientCentsIn), own],
    [EvidenceKind.patientSaid, patient, [said.join(LINE_JOIN)], own],
    [
      EvidenceKind.preference,
      contactFacts,
      [
        ...(prefs?.period ? [PERIOD_PREFIX + prefs.period] : []),
        ...(prefs?.weekdays ?? []).map((day) => WEEKDAY_PREFIX + String(day)),
      ],
      own,
    ],
  ];
}

function toolEntries(facts: ToolFacts, own: EvidenceScope): Entry[] {
  const paid = facts.actions.filter((one) => one === ActionKind.paid);
  return [
    [price, tool, facts.cents, own],
    [time, tool, facts.times, own],
    [slot, tool, facts.slots ?? [], own],
    [discount, tool, facts.percents ?? [], own],
    [action, tool, facts.actions.filter((one) => one !== ActionKind.paid), own],
    [payment, tool, paid, own],
    [link, tool, facts.links, own],
    [name, tool, facts.names ?? [], own],
  ];
}

const ACTIONS: readonly string[] = Object.values(ActionKind);
const isAction = (value: string): value is ActionKind => ACTIONS.includes(value);

/** What the validation may lean on, read only from usable evidence. */
export function replyRules(input: AgentInput, turn: TurnLedger): ReplyRules {
  const of = (kind: EvidenceKind, sources?: readonly EvidenceSource[]) =>
    usableValues(turn, kind, sources);
  return {
    catalogCents: of(price, [catalog]).map(Number),
    pricesForbidden: input.profile.pricesForbidden,
    sensitivity: input.profile.sensitivity,
    forbiddenTerms: input.forbiddenTerms,
    // Times the tenant wrote anywhere in its profile are facts too (hours, knowledge, arrival).
    allowedTimes: of(time, [profile, history, state]),
    // H-123: only earlier offers and the agenda back "tenho às 9h"; the opening hours do not.
    offeredTimes: of(time, [history, state]),
    patientTimes: patientValues(turn, time),
    conditionalPrices: conditionalPrices(pricedTexts(input.profile), centsIn),
    patientCents: patientValues(turn, price).map(Number),
    patientText: patientValues(turn, EvidenceKind.patientSaid).join(LINE_JOIN),
    lastExchange: lastExchange(input),
    // H-95: a day with a time must be one the state or an earlier (checked) reply already holds.
    knownSlots: of(slot, [state, history]),
    // Live appointments: a reply may restate them ("está marcada para quarta às 11h").
    bookedTimes: of(appointment),
    // H-99: "que horas são?" answered with the state's clock is no invented time.
    now: input.state.now,
    // H-118: the professional's own voice never names him in the third person.
    ...(input.profile.identity === Identity.professional
      ? { ownName: input.profile.professionalName }
      : {}),
    knownNames: of(name, [profile, state]),
    facts: {
      ...turn.facts,
      cents: of(price, [tool]).map(Number),
      times: of(time, [tool]),
      slots: of(slot, [tool]),
      percents: of(discount).map(Number),
      actions: [...of(action), ...of(payment)].filter(isAction),
      links: of(link),
      names: of(name, [tool]),
    },
    ledger: { ledger: turn.ledger, ctx: turn.ctx },
  };
}

interface NameSources {
  profile: Pick<AgentProfile, 'professionalName' | 'services' | 'business'>;
  state: Pick<AgentInput['state'], 'contactName' | 'appointments' | 'done' | 'offers'>;
}

/** H-121: the person, the team, the services and the agenda lines are no third party. */
export function knownNames({ profile, state }: NameSources): string[] {
  return [
    state.contactName ?? '',
    profile.professionalName,
    ...(profile.business?.team ?? []),
    ...profile.services.map((service) => service.name),
    ...committedLines({ state }),
  ];
}

const committedLines = ({ state }: Pick<NameSources, 'state'>): string[] => [
  ...state.appointments,
  ...state.done,
  ...(state.offers ?? []),
];

/** Times the assistant already offered in earlier replies: those replies passed this same check. */
export const offeredTimes = (input: Pick<AgentInput, 'history'>): string[] =>
  textOf(input, ASSISTANT_ROLE).flatMap(timesIn);

/** The plain-text messages of one role. */
/** H-163: the assistant's last reply, and what the person wrote after it and before it. */
export function lastExchange(input: AgentInput): LastExchange | undefined {
  const { history } = input;
  const isReply = (message: { role: string }) => message.role === ASSISTANT_ROLE;
  const at = history.findLastIndex(isReply);
  if (at < 0) return undefined;
  const previous = history.slice(0, at).findLastIndex(isReply);
  const written = (from: number, to: number) =>
    textOf({ history: history.slice(from, to) }, USER_ROLE).join(LINE_JOIN);
  return {
    assistant: textOf({ history: history.slice(at, at + 1) }, ASSISTANT_ROLE).join(LINE_JOIN),
    patient: written(at + 1, history.length),
    before: written(previous + 1, at),
    services: input.profile.services.map((service) => service.name),
  };
}

function textOf({ history }: Pick<AgentInput, 'history'>, role: string): string[] {
  return history.flatMap((message) =>
    // H-191: the raw text (JSON.stringify turned a line break into a literal "\\n").
    message.role === role && !Array.isArray(message.content) ? [message.content] : [],
  );
}

function profileTimes({ profile }: AgentInput): string[] {
  const texts = [
    ...profile.hours,
    ...knowledgeTexts(profile),
    profile.arrival ?? '',
    profile.cancellationRule ?? '',
  ];
  return texts.flatMap(timesIn);
}

type CatalogProfile = Pick<AgentProfile, 'services' | 'business' | 'knowledge'>;

/** Services, packages and the amounts the owner wrote in the knowledge base ("pelo site: R$ 790"). */
export function catalogCents(profile: CatalogProfile): number[] {
  return [
    ...profile.services.map((service) => service.priceCents),
    ...(profile.business?.packages ?? []).map((item) => item.priceCents),
    ...knowledgeTexts(profile).flatMap(centsIn),
  ];
}

/** H-190: package names with their prices and the knowledge texts, where a condition may be written. */
const pricedTexts = (profile: CatalogProfile) => [
  // H-198: a service's own price is unconditional, so it opens that amount even if a sentence conditions it.
  ...profile.services.map((service) => ({ text: '', cents: service.priceCents })),
  ...(profile.business?.packages ?? []).map((item) => ({
    text: item.name,
    cents: item.priceCents,
  })),
  ...knowledgeTexts(profile).map((text) => ({ text })),
];

const knowledgeTexts = (profile: Pick<AgentProfile, 'knowledge'>): string[] =>
  profile.knowledge.map((item) => `${item.question} ${item.answer}`);
