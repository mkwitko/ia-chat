import type { ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { PLAYBOOK_MAX_STEP_CHARS } from './playbook-api';
import { PlaybookCopy as Copy } from './playbook-copy';
import type { StepsApi } from './use-steps';

export interface StepProps {
  step: StepsApi['list'][number];
  index: number;
  steps: StepsApi;
}

/** One numbered step of the flow: edited in place, turned off or moved without leaving it. */
export function StepCard({ step, index, steps }: Readonly<StepProps>) {
  return (
    <div
      className={cn(
        'grid h-full gap-3 rounded-2xl bg-card p-4 shadow-card transition-opacity',
        !step.enabled && 'opacity-60',
      )}
    >
      <StepHeader step={step} index={index} steps={steps} />
      <Textarea
        aria-label={Copy.stepLabel(index)}
        rows={3}
        value={step.text}
        maxLength={PLAYBOOK_MAX_STEP_CHARS}
        placeholder={Copy.placeholder}
        className={cn('min-h-20 field-sizing-content', !step.enabled && 'line-through')}
        onChange={(event) => {
          steps.change(index, { text: event.target.value });
        }}
      />
      <div className="flex items-center gap-1">
        <span className="flex-1 text-xs text-muted-foreground tabular-nums">
          {Copy.chars(step.text.length, PLAYBOOK_MAX_STEP_CHARS)}
        </span>
        <StepControls index={index} steps={steps} />
      </div>
    </div>
  );
}

function StepHeader({ step, index, steps }: Readonly<StepProps>) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums',
          step.enabled ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
        aria-hidden="true"
      >
        {index + 1}
      </span>
      <span className="flex-1 text-sm font-semibold">{Copy.stepLabel(index)}</span>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5 accent-primary"
          aria-label={Copy.stepOn(index)}
          checked={step.enabled}
          onChange={(event) => {
            steps.change(index, { enabled: event.target.checked });
          }}
        />
        {Copy.onLabel}
      </label>
    </div>
  );
}

function StepControls({ index, steps }: Readonly<Omit<StepProps, 'step'>>) {
  const last = index === steps.list.length - 1;
  return (
    <>
      {/* Up/down on the phone's vertical flow, left/right on the computer's horizontal one. */}
      <IconButton
        label={Copy.up(index)}
        disabled={index === 0}
        onClick={() => {
          steps.move(index, -1);
        }}
      >
        <ArrowUp className="lg:hidden" />
        <ArrowLeft className="hidden lg:block" />
      </IconButton>
      <IconButton
        label={Copy.down(index)}
        disabled={last}
        onClick={() => {
          steps.move(index, 1);
        }}
      >
        <ArrowDown className="lg:hidden" />
        <ArrowRight className="hidden lg:block" />
      </IconButton>
      <IconButton
        label={Copy.remove(index)}
        onClick={() => {
          steps.remove(index);
        }}
      >
        <Trash2 />
      </IconButton>
    </>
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
