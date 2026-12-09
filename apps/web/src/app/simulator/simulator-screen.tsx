import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { EditorScreen } from '../screens/editor-screen';
import { AreaField } from '../setup/fields';
import { CommonCopy } from '../setup/setup-copy';
import { useBilling } from '../billing/billing-api';
import { SetupCheckCard } from '../setup-check/setup-check-card';
import { Chat } from './chat';
import { Comparison } from './comparison';
import { ScenarioCheck, ScenarioPicker } from './scenarios';
import { SimulatorCopy as Copy } from './simulator-copy';
import { SimulatorLocked } from './simulator-locked';
import { useSimulation, type Simulation } from './use-simulation';

const CARD = 'rounded-2xl bg-card p-5 shadow-card md:p-6';
const MAX_MESSAGE = 1_000; // same limit as the API
const ASK_FIELD = 'simulator-message';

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
            <ChatOrScenarios chat={chat} />
          </div>
          {chat.scenario && <ScenarioCheck scenario={chat.scenario} />}
          {chat.pair && <Comparison pair={chat.pair} />}
          <div className={CARD}>
            <Composer chat={chat} />
          </div>
        </div>
        <div className="grid gap-5 lg:sticky lg:top-6">
          <Notes />
          <SetupCheckCard className="mx-0" />
        </div>
      </div>
    </EditorScreen>
  );
}

/** H-129: an empty chat offers the fixed scenarios; once it has lines, the conversation. */
function ChatOrScenarios({ chat }: Readonly<{ chat: Simulation }>) {
  if (chat.lines.length > 0) return <Chat lines={chat.lines} />;
  return (
    <div className="grid gap-4">
      <ScenarioPicker onPick={chat.runScenario} disabled={chat.pending} />
      <Chat lines={chat.lines} />
    </div>
  );
}

function Composer({ chat }: Readonly<{ chat: Simulation }>) {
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
    <aside className={`${CARD} grid gap-3 text-sm`}>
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
