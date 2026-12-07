import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { Route } from '@/routes';
import { EditorScreen } from '../screens/editor-screen';
import { AreaField } from '../setup/fields';
import { CommonCopy } from '../setup/setup-copy';
import { useBilling } from '../billing/billing-api';
import { Chat } from './chat';
import { Comparison } from './comparison';
import {
  SimRole,
  TOO_MANY_REQUESTS,
  useSimulatorCompare,
  useSimulatorTurn,
  type Comparison as Pair,
  type ChatLine,
  type SimulatedMessage,
} from './simulator-api';
import { SimulatorCopy as Copy } from './simulator-copy';
import { SimulatorLocked } from './simulator-locked';

const CARD = 'rounded-2xl bg-card p-5 shadow-card md:p-6';
const UNAVAILABLE = 503;
const PAYMENT_REQUIRED = 402;
const MAX_MESSAGE = 1_000; // same limit as the API
const ASK_FIELD = 'simulator-message';

const failureText = (error: Error) => {
  if (!(error instanceof ApiError)) return Copy.failed;
  if (error.status === PAYMENT_REQUIRED) return Copy.locked;
  if (error.status === TOO_MANY_REQUESTS) return Copy.tooMany;
  return error.status === UNAVAILABLE ? Copy.off : Copy.failed;
};

const plainOf = ({ role, text }: ChatLine): SimulatedMessage => ({ role, text });

/** Spec 10, "Simulador": nothing is stored (the chat lives in this screen) and nothing is sent. */
export function SimulatorScreen() {
  const billing = useBilling();
  if (billing.data && !billing.data.aiAllowed) return <SimulatorLocked />;
  return <OpenSimulator />;
}

function OpenSimulator() {
  const chat = useSimulation();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
      bare
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-5">
          <div className={`${CARD} min-h-64`}>
            <Chat lines={chat.lines} />
          </div>
          {chat.pair && <Comparison pair={chat.pair} />}
          <div className={CARD}>
            <Composer chat={chat} />
          </div>
        </div>
        <Notes />
      </div>
    </EditorScreen>
  );
}

function useSimulation() {
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState('');
  const [compare, setCompare] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);
  const turn = useSimulatorTurn();
  const both = useSimulatorCompare();
  const send = () => {
    const text = draft.trim();
    if (!text || turn.isPending || both.isPending) return;
    const next: ChatLine[] = [...lines, { role: SimRole.patient, text }];
    setLines(next);
    setDraft('');
    setPair(null);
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
  const reset = () => {
    turn.reset();
    both.reset();
    setPair(null);
    setLines([]);
    setDraft('');
  };
  const pending = turn.isPending || both.isPending;
  return { lines, draft, setDraft, send, reset, pending, compare, setCompare, pair };
}

function Composer({ chat }: Readonly<{ chat: ReturnType<typeof useSimulation> }>) {
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        chat.send();
      }}
    >
      <AreaField
        id={ASK_FIELD}
        label={Copy.fieldLabel}
        value={chat.draft}
        onChange={chat.setDraft}
        maxLength={MAX_MESSAGE}
        placeholder={Copy.placeholder}
      />
      <CompareToggle checked={chat.compare} onChange={chat.setCompare} />
      <div className="flex gap-2">
        <Button type="submit" pending={chat.pending} disabled={!chat.draft.trim()}>
          {Copy.send}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={chat.reset}
          disabled={chat.lines.length === 0}
        >
          {Copy.reset}
        </Button>
      </div>
    </form>
  );
}

function CompareToggle({
  checked,
  onChange,
}: Readonly<{ checked: boolean; onChange: (value: boolean) => void }>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        checked={checked}
        className="size-5 accent-primary"
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span>
        {Copy.compare}
        <span className="block text-sm text-muted-foreground">{Copy.compareHint}</span>
      </span>
    </label>
  );
}

function Notes() {
  return (
    <aside className={`${CARD} grid gap-3 text-sm lg:sticky lg:top-6`}>
      <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <ShieldCheck className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p role="note" className="font-medium">
        {Copy.notice}
      </p>
      <p className="text-muted-foreground">{Copy.limits}</p>
    </aside>
  );
}
