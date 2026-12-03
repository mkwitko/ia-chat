import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { useOnboarding } from '../onboarding/onboarding-api';
import { EditorScreen } from '../screens/editor-screen';
import { RiseItem } from '../screens/rise';
import { FormActions } from '../setup/fields';
import { feedback } from '../setup/feedback';
import { CommonCopy } from '../setup/setup-copy';
import { PlaybookCopy as Copy } from './playbook-copy';
import { DEFAULT_PLAYBOOKS } from './playbook-defaults';
import {
  PLAYBOOK_MAX_STEP_CHARS,
  PLAYBOOK_MAX_STEPS,
  usePlaybook,
  useSavePlaybook,
  type PlaybookStep,
} from './playbook-api';
import { specialtyGroup } from './specialty-group';
import { useSteps, type StepsApi } from './use-steps';

/** H-77: the default roteiro of the owner's area, every step on. */
export function readyPlaybook(specialty: string | null | undefined): PlaybookStep[] {
  return DEFAULT_PLAYBOOKS[specialtyGroup(specialty)].map((text) => ({ text, enabled: true }));
}

/** H-77, "Roteiro de atendimento": ordered steps the assistant follows, below the rules. */
export function PlaybookScreen() {
  const playbook = usePlaybook();
  const onboarding = useOnboarding();
  const ready = playbook.data && onboarding.data;
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
    >
      {!ready && !playbook.isError && <CardSkeleton />}
      {playbook.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void playbook.refetch()} />
      )}
      {ready && (
        <PlaybookForm
          saved={playbook.data.steps}
          fallback={readyPlaybook(onboarding.data.specialty)}
        />
      )}
    </EditorScreen>
  );
}

function PlaybookForm({
  saved,
  fallback,
}: Readonly<{ saved: PlaybookStep[] | null; fallback: PlaybookStep[] }>) {
  const steps = useSteps(saved ?? fallback);
  const save = useSavePlaybook();
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(steps.cleaned(), feedback);
      }}
    >
      <p className="flex gap-3 rounded-xl bg-jade-soft p-4 text-sm text-jade-ink">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        {saved ? Copy.rulesNote : `${Copy.ready} ${Copy.rulesNote}`}
      </p>
      <ol className="grid gap-3">
        {steps.list.map((step, index) => (
          <RiseItem key={step.key} index={index}>
            <StepRow step={step} index={index} steps={steps} />
          </RiseItem>
        ))}
      </ol>
      <ListActions
        steps={steps}
        onReset={() => {
          steps.reset(fallback);
        }}
      />
      <div>
        <FormActions pending={save.isPending} />
      </div>
    </form>
  );
}

interface RowProps {
  step: StepsApi['list'][number];
  index: number;
  steps: StepsApi;
}

function StepRow({ step, index, steps }: Readonly<RowProps>) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl bg-card p-3 shadow-card">
      <input
        type="checkbox"
        className="size-5 accent-primary"
        aria-label={Copy.stepOn(index)}
        checked={step.enabled}
        onChange={(event) => {
          steps.change(index, { enabled: event.target.checked });
        }}
      />
      <Textarea
        aria-label={Copy.stepLabel(index)}
        rows={2}
        value={step.text}
        maxLength={PLAYBOOK_MAX_STEP_CHARS}
        placeholder={Copy.placeholder}
        className={
          step.enabled
            ? 'min-h-16 field-sizing-content'
            : 'min-h-16 field-sizing-content text-muted-foreground line-through'
        }
        onChange={(event) => {
          steps.change(index, { text: event.target.value });
        }}
      />
      <StepControls index={index} steps={steps} />
    </div>
  );
}

function StepControls({ index, steps }: Readonly<Omit<RowProps, 'step'>>) {
  const last = index === steps.list.length - 1;
  return (
    <div className="col-start-2 flex justify-end gap-1">
      <IconButton
        label={Copy.up(index)}
        disabled={index === 0}
        onClick={() => {
          steps.move(index, -1);
        }}
      >
        <ArrowUp />
      </IconButton>
      <IconButton
        label={Copy.down(index)}
        disabled={last}
        onClick={() => {
          steps.move(index, 1);
        }}
      >
        <ArrowDown />
      </IconButton>
      <IconButton
        label={Copy.remove(index)}
        onClick={() => {
          steps.remove(index);
        }}
      >
        <Trash2 />
      </IconButton>
    </div>
  );
}

export function IconButton({
  label,
  disabled,
  onClick,
  children,
}: Readonly<{ label: string; disabled?: boolean; onClick: () => void; children: ReactNode }>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

function ListActions({ steps, onReset }: Readonly<{ steps: StepsApi; onReset: () => void }>) {
  const full = steps.list.length >= PLAYBOOK_MAX_STEPS;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={full} onClick={steps.add}>
          <Plus aria-hidden="true" />
          {Copy.add}
        </Button>
        <Button type="button" variant="ghost" onClick={onReset}>
          <RotateCcw aria-hidden="true" />
          {Copy.reset}
        </Button>
      </div>
      {full && <p className="text-sm text-muted-foreground">{Copy.full(PLAYBOOK_MAX_STEPS)}</p>}
    </div>
  );
}
