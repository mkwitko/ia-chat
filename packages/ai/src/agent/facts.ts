import { slotOfIso } from './dated.ts';

// What the tools of this turn established (spec 04, "Validação da saída"): only these
// prices, times and actions may appear in the answer besides the tenant's catalog.

export const ActionKind = {
  booked: 'booked',
  cancelled: 'cancelled',
  rescheduled: 'rescheduled',
  /** H-52: a tool showed a deposit with status paid; only then "recebemos o Pix" may be said. */
  paid: 'paid',
} as const;
export type ActionKind = (typeof ActionKind)[keyof typeof ActionKind];

/** Spec 04 write tools whose success allows the matching claim in the answer. */
const ACTION_BY_TOOL: Readonly<Record<string, ActionKind>> = {
  agendar: ActionKind.booked,
  remarcar: ActionKind.rescheduled,
  cancelar: ActionKind.cancelled,
  // "Está confirmado" claims count as the booking standing (validate.ts maps them to `booked`).
  confirmar_presenca: ActionKind.booked,
};
const TIME_KEYS = new Set(['inicio', 'fim', 'novo_inicio', 'start', 'expira_em']);
const DEPOSIT_KEY = 'situacao_sinal';
const DEPOSIT_PAID = 'pago';
/** H-120: a booking held until the deposit is paid; it is reserved, not confirmed. */
const DEPOSIT_WAITING = 'aguardando';
const START_KEY = 'inicio';
const ANY_TIME = '*';
// H-112: consultar_descontos returns the ready amounts; they are facts like a catalogue price.
const CENTS_KEYS = new Set([
  'valor_centavos',
  'price_cents',
  'priceCents',
  'desconto_centavos',
  'valor_com_desconto_centavos',
]);
/** H-112: a whole percent the discount tool returned; the only one a reply may call a discount. */
const PERCENT_KEY = 'desconto_percentual';
const ERROR_KEY = 'erro';
const PROFESSIONAL_KEY = 'profissional';
/** H-84, approve mode: the tool only proposed; nothing is done until the professional approves. */
const PROPOSAL_KEY = 'proposta';
/** H-83: the booking link enviar_link_agendamento made; the only one the reply may carry. */
export const BOOKING_LINK_KEY = 'link_agendamento';
const ISO_TIME = /T(\d{2}:\d{2})/;

export interface ToolFacts {
  cents: number[];
  times: string[];
  /** H-95: "DD/MM HH:MM" of the same tool times, for a day written with a time. */
  slots?: string[];
  /** H-112: discount percentages of the discount tool. */
  percents?: number[];
  actions: ActionKind[];
  links: string[];
  /** H-118: tools that ran without error in the turn ("anotei" needs a recording one). */
  tools?: string[];
  /** H-121: every tool called in the turn, refused ones too ("primeira_vez" was a consult). */
  tried?: string[];
  /** H-121: professionals the tools named (`profissional`); no third party in the reply. */
  names?: string[];
  /** H-120: a tool showed a deposit still waiting: the slot is only reserved. */
  depositWaiting?: boolean;
  /** H-123: HH:MM of the appointments whose deposit waits; "*" when the tool gave no time. */
  waitingTimes?: string[];
}

export interface ToolOutput {
  tool: string;
  output: unknown;
}

export function factsFromToolOutputs(outputs: readonly ToolOutput[]): ToolFacts {
  const facts: Required<ToolFacts> = {
    depositWaiting: false,
    cents: [],
    times: [],
    slots: [],
    percents: [],
    actions: [],
    links: [],
    tools: [],
    tried: [],
    names: [],
    waitingTimes: [],
  };
  for (const { tool, output } of outputs) {
    collect(output, facts);
    const action = ACTION_BY_TOOL[tool];
    if (action && !hasError(output) && !proposed(output)) facts.actions.push(action);
    if (!hasError(output)) facts.tools.push(tool);
    facts.tried.push(tool);
  }
  return {
    cents: [...new Set(facts.cents)],
    times: [...new Set(facts.times)],
    slots: [...new Set(facts.slots)],
    percents: [...new Set(facts.percents)],
    actions: [...new Set(facts.actions)],
    links: [...new Set(facts.links)],
    tools: [...new Set(facts.tools)],
    tried: [...new Set(facts.tried)],
    names: [...new Set(facts.names)],
    ...(facts.depositWaiting
      ? { depositWaiting: true, waitingTimes: [...new Set(facts.waitingTimes)] }
      : {}),
  };
}

function proposed(output: unknown): boolean {
  return output instanceof Object && PROPOSAL_KEY in output;
}

function collect(value: unknown, facts: Required<ToolFacts>): void {
  if (Array.isArray(value)) {
    for (const item of value) collect(item, facts);
    return;
  }
  if (!(value instanceof Object)) return;
  if (DEPOSIT_KEY in value && value[DEPOSIT_KEY] === DEPOSIT_WAITING) waitingAt(value, facts);
  for (const [key, item] of Object.entries(value)) collectEntry(key, item, facts);
}

function collectEntry(key: string, item: unknown, facts: Required<ToolFacts>): void {
  if (TIME_KEYS.has(key)) {
    collectTime(String(item), facts);
    return;
  }
  if (key === BOOKING_LINK_KEY) {
    facts.links.push(String(item));
    return;
  }
  if (key === DEPOSIT_KEY) {
    collectDeposit(item, facts);
    return;
  }
  if (key === PROFESSIONAL_KEY && typeof item === typeof key) {
    facts.names.push(String(item));
    return;
  }
  if (key === PERCENT_KEY && Number.isInteger(item)) {
    facts.percents.push(Number(item));
    return;
  }
  if (CENTS_KEYS.has(key) && Number.isInteger(item)) {
    facts.cents.push(Number(item));
    return;
  }
  collect(item, facts);
}

function collectDeposit(status: unknown, facts: Required<ToolFacts>): void {
  if (status === DEPOSIT_PAID) facts.actions.push(ActionKind.paid);
  if (status === DEPOSIT_WAITING) facts.depositWaiting = true;
}

/** H-123: the appointment start next to a waiting deposit; without one, every booking waits. */
function waitingAt(value: object, facts: Required<ToolFacts>): void {
  const start = START_KEY in value ? ISO_TIME.exec(String(value[START_KEY]))?.[1] : undefined;
  facts.waitingTimes.push(start ?? ANY_TIME);
}

function collectTime(value: string, facts: Required<ToolFacts>): void {
  const time = ISO_TIME.exec(value)?.[1];
  if (time) facts.times.push(time);
  const slot = slotOfIso(value);
  if (slot) facts.slots.push(slot);
}

function hasError(output: unknown): boolean {
  return output instanceof Object && ERROR_KEY in output;
}
