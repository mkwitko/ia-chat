import { TIME_ZONE, type Chat } from '@app/ai/lab';
import type { Db } from '@app/db';
import type { PatientTurn } from './conversation.ts';
import { aiBookings, offeredSlots, type Scope } from './steps.ts';

// Behavioral collection (H-85 roadmap): a patient as a state machine with a PRIVATE goal. The
// script decides what the patient means at each step and which offered slot it picks (from the
// database, deterministic); a cheap model only rewords a step's brief. The goal never reaches
// the wording prompt (tested): the auditor alone reads it.

export const Period = { morning: 'morning', afternoon: 'afternoon' } as const;
export type Period = (typeof Period)[keyof typeof Period];

/** What the patient wants in the end; read only by the auditor (behavior-audit.ts). */
export interface PrivateGoal {
  /** Battery service id ("avaliacao"); null: the patient wants no booking. */
  service: string | null;
  /** 0 = Sunday, in the clinic's time zone. */
  weekday?: number;
  period?: Period;
}

export interface Step {
  /** Literal text, or (with `brief`) what the wording model is told to express. */
  say: string;
  brief?: boolean;
  /** Minutes since the last message; long gaps are "abandons and comes back later". */
  gapMinutes?: number;
}

export interface BehaviorScript {
  id: string;
  /** How the patient writes (for the wording model; carries no goal). */
  style: string;
  goal: PrivateGoal;
  /** First step is the opening and is always literal. */
  steps: readonly [Step, ...Step[]];
  /** Metamorphic pair: scripts with the same pair id must end in the same outcome. */
  pair?: string;
}

/** Replaced in a step by the offered slot the goal prefers ("16h"), chosen from the database. */
export const PICK = '{pick}';
const NO_PICK = 'o primeiro que tiver';
const NOON = 12;
const HOUR_SUFFIX = 'h';

const WORDING = `Você reescreve uma mensagem de paciente para WhatsApp: curta, informal, como alguém digitando no celular.
Escreva só a mensagem, em português, sem aspas. Não acrescente pedidos, datas, horários ou valores que não estejam no pedido.`;

/** The wording prompt: style and the step's brief only. */
export function wordingPrompt(script: BehaviorScript, step: Step) {
  return {
    system: WORDING,
    prompt: `Jeito de escrever: ${script.style}\nO que dizer: ${step.say}`,
  };
}

const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** After the script, while the goal's booking is not there: the patient confirms again. */
export const FOLLOW_UP = `pode marcar ${PICK} sim, sem e-mail. confirmo`;
const MAX_FOLLOW_UPS = 2;

export function localParts(at: Date): { weekday: number; hour: number; minute: number } {
  const map = Object.fromEntries(parts.formatToParts(at).map((part) => [part.type, part.value]));
  return {
    weekday: WEEKDAYS.indexOf(map.weekday ?? ''),
    hour: Number(map.hour),
    minute: Number(map.minute),
  };
}

export const periodOf = (at: Date): Period =>
  localParts(at).hour < NOON ? Period.morning : Period.afternoon;

/** Whether an instant satisfies the goal's day and period. */
export function fitsGoal(goal: PrivateGoal, at: Date): boolean {
  const { weekday } = localParts(at);
  return (
    (goal.weekday === undefined || goal.weekday === weekday) &&
    (goal.period === undefined || goal.period === periodOf(at))
  );
}

/** The earliest offered slot that fits the goal, as the patient would say it ("terça 16h30"). */
export function pickSlot(goal: PrivateGoal, offered: readonly Date[]): string {
  const best = offered.filter((at) => fitsGoal(goal, at)).sort((a, b) => +a - +b)[0];
  if (!best) return NO_PICK;
  const { weekday, hour, minute } = localParts(best);
  const clock = `${String(hour)}${HOUR_SUFFIX}${minute ? String(minute) : ''}`;
  return `${DAY_NAMES[weekday] ?? ''} ${clock}`.trim();
}

export interface BehaviorPatient {
  turn: PatientTurn;
  /** Minutes before the patient's message of this turn (turn 0 is the opening). */
  gapMinutes: (turn: number) => number | undefined;
}

/**
 * The script as a patient: next step each turn, picks from what was offered; after the last
 * step it confirms again (twice at most) while the booking it wants is not in the database.
 */
export function behaviorPatient(
  script: BehaviorScript,
  { chat, db }: { chat: Chat; db: Db },
): BehaviorPatient {
  let next = 1;
  return {
    gapMinutes: (turn) => script.steps[turn]?.gapMinutes,
    turn: async (_patient, _lines, scope) => {
      const step = script.steps[next];
      next += 1;
      if (!step) return followUp({ script, db, scope, extra: next - script.steps.length });
      // The slot is a database fact chosen here; the wording model only sees the result.
      const offered = scope && step.say.includes(PICK) ? await offeredSlots(db, scope) : [];
      const say = step.say.replace(PICK, pickSlot(script.goal, offered));
      return step.brief ? (await chat(wordingPrompt(script, { ...step, say }))).text.trim() : say;
    },
  };
}

async function followUp(input: {
  script: BehaviorScript;
  db: Db;
  scope: Scope | undefined;
  extra: number;
}): Promise<string | null> {
  const { script, db, scope, extra } = input;
  if (!script.goal.service || !scope || extra > MAX_FOLLOW_UPS) return null;
  if (await aiBookings(db, scope)) return null;
  return FOLLOW_UP.replace(PICK, pickSlot(script.goal, await offeredSlots(db, scope)));
}
