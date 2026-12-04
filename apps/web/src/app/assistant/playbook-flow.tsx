import type { ReactNode } from 'react';
import { CalendarCheck, MessageCircle, Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyArt } from '../screens/empty-art';
import { EmptyState } from '../screens/empty-state';
import { RiseItem } from '../screens/rise';
import { PlaybookCopy as Copy, FlowCopy } from './playbook-copy';
import { StepCard } from './playbook-step';
import type { StepsApi } from './use-steps';

/**
 * Owner, 03/12/2026 ("tipo um grafo? ou algo horizontal"): the roteiro is linear, so a journey,
 * not a graph. From the first message to the booking: vertical on the phone, a row that scrolls
 * sideways inside its own box from 1024 px.
 */
export function StepsFlow({ steps }: Readonly<{ steps: StepsApi }>) {
  return (
    <ol className="flex flex-col gap-0 lg:flex-row lg:items-stretch lg:overflow-x-auto lg:pb-3">
      <Node icon={<MessageCircle className="size-4" />} label={FlowCopy.start} />
      {steps.list.map((step, index) => (
        <RiseItem
          key={step.key}
          index={index}
          className="flex flex-col items-stretch lg:flex-row lg:items-stretch"
        >
          <Connector />
          <div className="lg:w-64 lg:shrink-0">
            <StepCard step={step} index={index} steps={steps} />
          </div>
        </RiseItem>
      ))}
      <Connector />
      <Node icon={<CalendarCheck className="size-4" />} label={FlowCopy.end} done />
    </ol>
  );
}

function Node({ icon, label, done }: Readonly<{ icon: ReactNode; label: string; done?: boolean }>) {
  return (
    <li className="flex shrink-0 justify-center lg:items-center">
      <span
        className={
          done
            ? 'flex items-center gap-2 rounded-full bg-jade px-4 py-2 text-sm font-semibold text-jade-ink'
            : 'flex items-center gap-2 rounded-full bg-jade-soft px-4 py-2 text-sm font-semibold text-jade-ink'
        }
      >
        <span aria-hidden="true">{icon}</span>
        {label}
      </span>
    </li>
  );
}

/** The line between two stops: down on the phone, across on the computer. */
function Connector() {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center">
      <span className="h-6 w-0.5 rounded-full bg-line-strong lg:h-0.5 lg:w-6" />
    </span>
  );
}

/** No step left: a centred card with the drawing and the two ways to start again. */
export function EmptyFlow({
  onTemplate,
  onAdd,
}: Readonly<{ onTemplate: () => void; onAdd: () => void }>) {
  return (
    <EmptyState
      art={EmptyArt.playbook}
      title={Copy.emptyTitle}
      body={Copy.emptyBody}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={onTemplate}>
            <Sparkles aria-hidden="true" />
            {Copy.templates.area.label}
          </Button>
          <Button type="button" variant="outline" onClick={onAdd}>
            <Plus aria-hidden="true" />
            {Copy.add}
          </Button>
        </div>
      }
    />
  );
}
