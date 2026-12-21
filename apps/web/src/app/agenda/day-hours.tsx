import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { AvailabilityCopy as Copy } from './agenda-copy';
import type { RuleWindow } from './agenda-api';
import { DEFAULT_PAUSE, type SimplePlan } from './day-plan';
import { DayState } from './rules-model';

export function StateSwitch({
  name,
  state,
  canBeOnRequest,
  onChange,
}: Readonly<{
  name: string;
  state: DayState;
  canBeOnRequest: boolean;
  onChange: (state: DayState) => void;
}>) {
  const options = [
    { value: DayState.open, label: Copy.stateOpen },
    ...(canBeOnRequest ? [{ value: DayState.onRequest, label: Copy.stateOnRequest }] : []),
    { value: DayState.closed, label: Copy.stateClosed },
  ];
  return (
    <div role="group" aria-label={name} className="flex gap-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={state === option.value}
          onClick={() => {
            onChange(option.value);
          }}
          className={cn(
            'min-h-11 rounded-full border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            state === option.value
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-input bg-card',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function TimeInput({
  label,
  value,
  onChange,
}: Readonly<{ label: string; value: string; onChange: (value: string) => void }>) {
  return (
    <Input
      type="time"
      aria-label={label}
      value={value}
      required
      className="w-32"
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

function Range({
  name,
  start,
  end,
  onChange,
}: Readonly<{
  name: string;
  start: string;
  end: string;
  onChange: (range: { start: string; end: string }) => void;
}>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground" aria-hidden="true">
        {Copy.from}
      </span>
      <TimeInput
        label={`${name}: ${Copy.from}`}
        value={start}
        onChange={(next) => {
          onChange({ start: next, end });
        }}
      />
      <span className="text-sm text-muted-foreground" aria-hidden="true">
        {Copy.toShort}
      </span>
      <TimeInput
        label={`${name}: ${Copy.to}`}
        value={end}
        onChange={(next) => {
          onChange({ start, end: next });
        }}
      />
    </div>
  );
}

export function Hours({
  name,
  plan,
  onChange,
}: Readonly<{ name: string; plan: SimplePlan; onChange: (plan: SimplePlan) => void }>) {
  const { pause } = plan;
  return (
    <div className="grid gap-2">
      <Range
        name={name}
        start={plan.start}
        end={plan.end}
        onChange={(range) => {
          onChange({ ...plan, ...range });
        }}
      />
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="size-5"
          checked={pause !== null}
          onChange={(event) => {
            onChange({ ...plan, pause: event.target.checked ? DEFAULT_PAUSE : null });
          }}
        />
        {Copy.pause}
      </label>
      {pause && (
        <Range
          name={`${name} (${Copy.pause})`}
          start={pause.start}
          end={pause.end}
          onChange={(range) => {
            onChange({ ...plan, pause: range });
          }}
        />
      )}
    </div>
  );
}

/** Three or more saved windows: listed as they are, never dropped unless "Simplificar" is tapped. */
export function Many({
  name,
  windows,
  onSimplify,
}: Readonly<{ name: string; windows: RuleWindow[]; onSimplify: () => void }>) {
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-sm">{Copy.manyWindows(windows.map((one) => `${one.start}–${one.end}`))}</p>
      <Button
        type="button"
        variant="secondary"
        aria-label={`${name}: ${Copy.simplify}`}
        onClick={onSimplify}
      >
        {Copy.simplify}
      </Button>
    </div>
  );
}
