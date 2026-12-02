import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Ring } from '../screens/ring';
import { Section } from '../screens/section';
import type { ResultsView } from './results-api';
import { ResultsCopy } from './results-copy';

const Copy = ResultsCopy.charts;
const RING = 112;
const STROKE = 14;
const PERCENT = 100;
/** "Faltaram": hatched ink, not red (DESIGN.md: red is urgency only). */
export const HATCH =
  'bg-[repeating-linear-gradient(135deg,var(--ink-2)_0_2px,transparent_2px_5px)] ring-1 ring-inset ring-muted-foreground';

interface Part {
  label: string;
  count: number;
  /** A fill class; the legend repeats the label and the number, so colour is never alone. */
  tone: string;
}

/** Spec 10, "Resultados": one small drawing per question, only with enough sample. */
export function ResultsCharts({ results }: Readonly<{ results: ResultsView }>) {
  const { total } = results.escalation;
  const { attended, noShow, unmarked } = results.attendance;
  const attendance: Part[] = [
    { label: Copy.attended, count: attended, tone: 'bg-foreground' },
    { label: Copy.noShow, count: noShow, tone: HATCH },
    { label: Copy.unmarked, count: unmarked, tone: 'bg-line-strong' },
  ];
  // Same rule as the rates: no drawing below the minimum sample (a share of 3 says nothing).
  const showAnswered = total >= results.minSample;
  const showAttendance = attended + noShow + unmarked >= results.minSample;
  if (!showAnswered && !showAttendance) return null;
  return (
    <Section title={Copy.title}>
      <div className="grid gap-3 px-4 md:grid-cols-2 md:px-0">
        {showAnswered && <WhoAnsweredCard results={results} />}
        {showAttendance && (
          <ChartCard title={Copy.attendance} parts={attendance}>
            <StackedBar parts={attendance} />
          </ChartCard>
        )}
      </div>
    </Section>
  );
}

/** The assistant's share of the period's conversations; null below the minimum sample. */
export function WhoAnsweredCard({ results }: Readonly<{ results: ResultsView }>) {
  const { handedOff, total } = results.escalation;
  if (total < results.minSample) return null;
  const answered: Part[] = [
    { label: Copy.byAssistant, count: total - handedOff, tone: 'bg-jade' },
    { label: Copy.toYou, count: handedOff, tone: 'bg-sun' },
  ];
  return (
    <ChartCard title={Copy.whoAnswered} parts={answered}>
      <ShareRing share={(total - handedOff) / total} />
    </ChartCard>
  );
}

interface ChartCardProps {
  title: string;
  parts: Part[];
  children: ReactNode;
}

function ChartCard({ title, parts, children }: Readonly<ChartCardProps>) {
  return (
    <figure className="grid content-start gap-4 rounded-2xl bg-card p-5 shadow-card">
      <figcaption className="font-semibold">{title}</figcaption>
      <div aria-hidden="true">{children}</div>
      <ul className="grid gap-1.5">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2 text-sm">
            <span className={cn('size-3 shrink-0 rounded-full', part.tone)} aria-hidden="true" />
            <span className="flex-1 text-muted-foreground">{part.label}</span>
            <span className="font-semibold tabular-nums">{part.count}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** The assistant's share in jade on a sun track (you), the share in the middle. */
function ShareRing({ share }: Readonly<{ share: number }>) {
  return (
    <Ring share={share} size={RING} stroke={STROKE} track="stroke-sun" fill="stroke-jade">
      <span className="text-xl font-semibold tabular-nums">{Math.round(share * PERCENT)}%</span>
    </Ring>
  );
}

function StackedBar({ parts }: Readonly<{ parts: Part[] }>) {
  const sum = parts.reduce((total, part) => total + part.count, 0);
  return (
    <div className="flex h-4 gap-1 overflow-hidden rounded-full">
      {parts
        .filter((part) => part.count > 0)
        .map((part) => (
          <span
            key={part.label}
            className={cn('h-full rounded-full', part.tone)}
            style={{ width: `${String((part.count / sum) * PERCENT)}%` }}
          />
        ))}
    </div>
  );
}
