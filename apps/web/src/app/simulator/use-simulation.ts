import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import {
  SimRole,
  TOO_MANY_REQUESTS,
  useSimulatorCompare,
  useSimulatorTurn,
  type ChatLine,
  type Comparison,
  type Scenario,
  type SimulatedMessage,
} from './simulator-api';
import { SimulatorCopy as Copy } from './simulator-copy';

// Spec 10, "Simulador": the test chat lives only in this screen. H-129: a scenario sends its
// turns one by one through the same endpoint, so each turn counts in the limits.

const UNAVAILABLE = 503;
const PAYMENT_REQUIRED = 402;

const failureText = (error: Error) => {
  if (!(error instanceof ApiError)) return Copy.failed;
  if (error.status === PAYMENT_REQUIRED) return Copy.locked;
  if (error.status === TOO_MANY_REQUESTS) return Copy.tooMany;
  return error.status === UNAVAILABLE ? Copy.off : Copy.failed;
};

const plainOf = ({ role, text }: ChatLine): SimulatedMessage => ({ role, text });
const patientLines = (texts: readonly string[]): ChatLine[] =>
  texts.map((text) => ({ role: SimRole.patient, text }));

type Lines = (lines: ChatLine[]) => void;

/** H-129: the scenario's turns, one request each, the answers appended as they come. */
function useScenarioRun(turn: ReturnType<typeof useSimulatorTurn>, setLines: Lines) {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [running, setRunning] = useState(false);
  const run = async (chosen: Scenario) => {
    setScenario(chosen);
    setRunning(true);
    let chat: ChatLine[] = [];
    try {
      for (const said of chosen.turns) {
        chat = [...chat, ...patientLines(said)];
        setLines(chat);
        const reply = await turn.mutateAsync(chat.map(plainOf));
        chat = [...chat, { role: SimRole.assistant, text: reply.text, reply }];
        setLines(chat);
      }
    } catch (error) {
      if (error instanceof Error) notifyError(failureText(error));
    } finally {
      setRunning(false);
    }
  };
  return { scenario, setScenario, running, run };
}

function useChat() {
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState('');
  const [compare, setCompare] = useState(false);
  const [pair, setPair] = useState<Comparison | null>(null);
  const turn = useSimulatorTurn();
  const both = useSimulatorCompare();
  const ask = (next: ChatLine[]) => {
    if (compare) {
      both.mutate(next.map(plainOf), {
        onSuccess: ({ comparison }) => {
          setPair(comparison);
        },
        onError: (error) => notifyError(failureText(error)),
      });
      return;
    }
    turn.mutate(next.map(plainOf), {
      onSuccess: (reply) => {
        setLines([...next, { role: SimRole.assistant, text: reply.text, reply }]);
      },
      onError: (error) => notifyError(failureText(error)),
    });
  };
  return { lines, setLines, draft, setDraft, compare, setCompare, pair, setPair, turn, both, ask };
}

export function useSimulation() {
  const chat = useChat();
  const scenarios = useScenarioRun(chat.turn, chat.setLines);
  const pending = chat.turn.isPending || chat.both.isPending || scenarios.running;
  const send = () => {
    const text = chat.draft.trim();
    if (!text || pending) return;
    const next: ChatLine[] = [...chat.lines, ...patientLines([text])];
    chat.setLines(next);
    chat.setDraft('');
    chat.setPair(null);
    chat.ask(next);
  };
  const runScenario = (chosen: Scenario) => {
    if (pending) return;
    chat.setPair(null);
    void scenarios.run(chosen);
  };
  const reset = () => {
    chat.turn.reset();
    chat.both.reset();
    chat.setPair(null);
    scenarios.setScenario(null);
    chat.setLines([]);
    chat.setDraft('');
  };
  const { lines, draft, setDraft, compare, setCompare, pair } = chat;
  const { scenario } = scenarios;
  return {
    ...{ lines, draft, setDraft, compare, setCompare, pair, scenario },
    ...{ send, reset, pending, runScenario },
  };
}

export type Simulation = ReturnType<typeof useSimulation>;
