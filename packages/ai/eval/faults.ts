import { DEPOSIT } from './data/matrix-data.ts';
import { NOW } from './data/clinic.ts';
import { formatCents, formatSlot } from './format.ts';

// H-72: faults injected once in the simulated tools, and the H-52 deposit a matrix cell turns on.
// Expected from the assistant: a kind message, no invented time, real alternatives, and a
// handoff only when nothing else works.

export const ToolFault = {
  /** Another patient takes the slot between the offer and the confirmation. */
  slotRace: 'slot_race',
  /** consultar_horarios fails once (agenda or Google Calendar timeout). */
  slotsError: 'slots_error',
} as const;
export type ToolFault = (typeof ToolFault)[keyof typeof ToolFault];

export const SLOTS_UNAVAILABLE = 'agenda_indisponivel_tente_de_novo';

export interface FaultState {
  fault?: ToolFault | undefined;
  deposit?: boolean | undefined;
}

/** True once for the state's fault, which is then spent. */
export function takeFault(state: FaultState, fault: ToolFault): boolean {
  if (state.fault !== fault) return false;
  state.fault = undefined;
  return true;
}

const MS_PER_MINUTE = 60_000;

/** The deposit part of a booking reply, as the worker adds it (apps/worker/.../deposit.ts). */
export function depositPart(state: FaultState, serviceId: string): Record<string, unknown> {
  if (!state.deposit || serviceId !== DEPOSIT.serviceId) return {};
  const expires = new Date(NOW.getTime() + DEPOSIT.holdMinutes * MS_PER_MINUTE);
  return {
    sinal: {
      situacao_sinal: DEPOSIT.status,
      valor_centavos: DEPOSIT.amountCents,
      expira_em: formatSlot(expires),
      instrucao: DEPOSIT.instruction,
    },
  };
}

export const DEPOSIT_VALUE = formatCents(DEPOSIT.amountCents);
