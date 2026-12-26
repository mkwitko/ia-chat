import type { Billing } from '../billing/billing-api';

// Which Início a professional sees (owner, 03/12/2026: "está bem esquisito, ainda mais sem dados").
// Before the assistant is on, a setup path; on but nobody yet, a welcome; then the day. Pure, so
// tested.

export const HomeMode = {
  /** The assistant is not on yet: what is left to start, one next step. */
  setup: 'setup',
  /** On, but no patient has written or booked yet: a welcome, no empty charts. */
  waiting: 'waiting',
  /** The day at a glance. */
  day: 'day',
} as const;
export type HomeMode = (typeof HomeMode)[keyof typeof HomeMode];

export interface ModeFacts {
  assistantOn: boolean;
  /** Anything to show: contacts this month, appointments today or something waiting. */
  hasData: boolean;
}

export function homeModeOf({ assistantOn, hasData }: ModeFacts): HomeMode {
  if (hasData) return HomeMode.day;
  return assistantOn ? HomeMode.waiting : HomeMode.setup;
}

export const SetupStep = {
  whatsapp: 'whatsapp',
  services: 'services',
  hours: 'hours',
  plan: 'plan',
  activate: 'activate',
} as const;
export type SetupStep = (typeof SetupStep)[keyof typeof SetupStep];

export interface SetupFacts {
  whatsappConnected: boolean;
  services: number;
  hoursSet: boolean;
  /** Null when the server charges nothing (no billing): the plan step is left out. */
  planChosen: boolean | null;
}

export interface SetupPath {
  steps: readonly { step: SetupStep; done: boolean }[];
  done: number;
  /** The first step not done; the assistant is never on here, so there always is one. */
  next: SetupStep;
}

/** The setup path in the order it is done: the last step is always turning the assistant on. */
export function setupPathOf(facts: SetupFacts): SetupPath {
  const steps = [
    { step: SetupStep.whatsapp, done: facts.whatsappConnected },
    { step: SetupStep.services, done: facts.services > 0 },
    { step: SetupStep.hours, done: facts.hoursSet },
    ...(facts.planChosen === null ? [] : [{ step: SetupStep.plan, done: facts.planChosen }]),
    { step: SetupStep.activate, done: false },
  ];
  const next = steps.find((item) => !item.done)?.step ?? SetupStep.activate;
  return { steps, done: steps.filter((item) => item.done).length, next };
}

type PlanFacts = Pick<
  Billing,
  'enabled' | 'subscribed' | 'awaitingActivation' | 'setupFeeDue' | 'trialAvailable'
>;

/** Chosen once the fee is charged (or nothing is due); null when the server charges nothing or
 * the free days come first (H-266). */
export function planChosenOf(billing: PlanFacts | undefined): boolean | null {
  if (!billing?.enabled || billing.trialAvailable) return null;
  return billing.subscribed || billing.awaitingActivation || !billing.setupFeeDue;
}
