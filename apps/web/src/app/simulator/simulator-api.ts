import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors SimRole and SourceKind of @app/agent (the web does not import packages).
export const SimRole = { patient: 'patient', assistant: 'assistant' } as const;
export type SimRole = (typeof SimRole)[keyof typeof SimRole];

export const SourceKind = {
  service: 'service',
  package: 'package',
  address: 'address',
  arrival: 'arrival',
  knowledge: 'knowledge',
  tool: 'tool',
} as const;
export type SourceKind = (typeof SourceKind)[keyof typeof SourceKind];

export interface Source {
  kind: SourceKind;
  label: string;
  detail?: string;
}

export interface SimulatedMessage {
  role: SimRole;
  text: string;
}

export interface SimulationReply {
  text: string;
  fixed: boolean;
  handoff: boolean;
  sources: Source[];
  /** H-129: what the turn would do ("agendar …"), as a rehearsal; null when nothing. */
  action: string | null;
}

/** H-129: a fixed scenario; each turn is the patient's messages before the answer. */
export interface Scenario {
  key: string;
  title: string;
  check: string;
  turns: string[][];
}

/** A line of the test chat; only assistant lines carry what was used. */
export type ChatLine = SimulatedMessage & { reply?: SimulationReply };

const PATH = '/api/simulator';
const SCENARIOS_PATH = '/api/simulator/scenarios';
const POST = 'POST';
export const TOO_MANY_REQUESTS = 429;

export function useSimulatorTurn() {
  return useMutation({
    mutationFn: (messages: SimulatedMessage[]) =>
      api<SimulationReply>(PATH, { method: POST, body: { messages } }),
  });
}

export interface Comparison {
  formal: SimulationReply;
  informal: SimulationReply;
}

/** Spec 10: the same question answered with both formalities; nothing is saved. */
export function useSimulatorCompare() {
  return useMutation({
    mutationFn: (messages: SimulatedMessage[]) =>
      api<{ comparison: Comparison }>(PATH, { method: POST, body: { messages, compare: true } }),
  });
}

export const useScenarios = () =>
  useQuery({
    queryKey: [SCENARIOS_PATH],
    queryFn: () => api<{ scenarios: Scenario[] }>(SCENARIOS_PATH),
    staleTime: Infinity,
  });
