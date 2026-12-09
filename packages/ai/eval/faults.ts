// H-72: faults injected once in the simulated tools.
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
}

/** True once for the state's fault, which is then spent. */
export function takeFault(state: FaultState, fault: ToolFault): boolean {
  if (state.fault !== fault) return false;
  state.fault = undefined;
  return true;
}
