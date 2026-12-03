import { Check, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { ProgressBar } from '../screens/progress-bar';
import { RiseItem } from '../screens/rise';
import { HomeCopy } from './home-copy';
import { SetupStep, type SetupPath } from './home-mode';

const Copy = HomeCopy.setup;

const STEP_PATH: Record<SetupStep, string> = {
  [SetupStep.whatsapp]: Route.clinicWhatsapp,
  [SetupStep.services]: Route.clinicServices,
  [SetupStep.hours]: Route.clinicHours,
  [SetupStep.plan]: Route.billing,
  // Meu consultório holds the "Ligar o assistente" card, with the price and what still stops it.
  [SetupStep.activate]: Route.clinic,
};

/**
 * Início before the assistant is on (owner, 03/12/2026): not a dashboard of zeros but a welcome,
 * centred under a drawing, with what is left, the progress and one button for the next step.
 */
export function SetupCard({ path }: Readonly<{ path: SetupPath }>) {
  const total = path.steps.length;
  return (
    <section
      aria-label={Copy.title}
      className="panel mx-4 grid justify-items-center gap-6 rounded-3xl bg-card px-5 py-10 text-center shadow-card md:mx-0 md:px-10 md:py-14"
    >
      <div className="grid max-w-md justify-items-center gap-3">
        <EmptyArtDrawing art={EmptyArt.home} />
        <h2 className="pt-2 text-xl text-balance">{Copy.title}</h2>
        <p className="text-pretty text-muted-foreground">{Copy.body(total - path.done)}</p>
      </div>
      <div className="grid w-full max-w-md gap-2">
        <ProgressBar value={path.done} total={total} label={Copy.progressLabel} />
        <p className="text-sm text-muted-foreground">{Copy.progress(path.done, total)}</p>
      </div>
      <Button asChild size="lg" className="w-full max-w-md sm:w-auto">
        <Link to={STEP_PATH[path.next]}>{Copy.steps[path.next]}</Link>
      </Button>
      <ol aria-label={Copy.listLabel} className="grid w-full max-w-md gap-2 text-left">
        {path.steps.map((item, index) => (
          <RiseItem key={item.step} index={index}>
            <StepRow step={item.step} done={item.done} next={item.step === path.next} n={index} />
          </RiseItem>
        ))}
      </ol>
      <p className="max-w-md text-sm text-pretty text-muted-foreground">{Copy.help}</p>
    </section>
  );
}

function StepRow({
  step,
  done,
  next,
  n,
}: Readonly<{ step: SetupStep; done: boolean; next: boolean; n: number }>) {
  return (
    <Link
      to={STEP_PATH[step]}
      aria-current={next ? 'step' : undefined}
      className={cn(
        'flex min-h-14 items-center gap-3 rounded-2xl px-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        next && 'bg-muted',
      )}
    >
      <span
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums',
          done && 'bg-jade-soft text-jade-ink',
          !done && (next ? 'bg-foreground text-background' : 'bg-muted'),
        )}
      >
        {done ? <Check className="size-4" strokeWidth={2.5} aria-hidden="true" /> : n + 1}
      </span>
      <span className={cn('min-w-0 flex-1', done && 'text-muted-foreground')}>
        {Copy.steps[step]}
        {done && <span className="sr-only"> · {Copy.done}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
