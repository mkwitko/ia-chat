import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { dayOf, stripDay } from '../agenda/agenda-dates';
import { useAgenda } from '../agenda/agenda-api';
import { HATCH } from '../results/results-charts';
import { HomeCopy } from './home-copy';
import { CHART_DAYS, chartDays, chartStart, totalOf, type ChartDay } from './agenda-chart-model';

const Copy = HomeCopy.dashboard;
const BAR_PX = 144;
/** Room under the bars for the day's number. */
const LABEL_PX = 40;
const MIN_SCALE = 4;

/** Ink for who came, hatched for who missed, grey for what is still open (DESIGN.md: no red). */
const TONES = [
  { key: 'attended', label: Copy.attended, tone: 'bg-foreground' },
  { key: 'noShow', label: Copy.noShow, tone: HATCH },
  { key: 'open', label: Copy.open, tone: 'bg-line-strong' },
] as const;

/** Spec 10, "Início" (owner, 02/12/2026): the agenda a week back and a week ahead, a bar a day. */
export function AgendaChart({ timezone }: Readonly<{ timezone: string }>) {
  const today = dayOf(new Date().toISOString(), timezone);
  const start = chartStart(today);
  const agenda = useAgenda(start, CHART_DAYS).data;
  const days = agenda ? chartDays(agenda.appointments, start, timezone) : null;
  const scale = Math.max(MIN_SCALE, ...(days ?? []).map(totalOf));
  return (
    <figure className="grid content-start gap-4 rounded-2xl bg-card p-5 shadow-card">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{Copy.chartTitle}</span>
        <Link to={Route.agenda} className="text-sm text-muted-foreground hover:text-foreground">
          {Copy.openAgenda}
        </Link>
      </figcaption>
      <ol
        className="relative grid grid-cols-[repeat(14,minmax(0,1fr))] items-end gap-1.5"
        style={{ height: BAR_PX + LABEL_PX }}
      >
        {days?.every((day) => totalOf(day) === 0) && (
          <li className="absolute inset-x-0 top-1/3 text-center text-sm text-muted-foreground">
            {Copy.chartEmpty}
          </li>
        )}
        {(days ?? []).map((day) => (
          <Bar key={day.day} day={day} scale={scale} today={day.day === today} />
        ))}
      </ol>
      <Legend days={days ?? []} />
    </figure>
  );
}

function Bar({ day, scale, today }: Readonly<{ day: ChartDay; scale: number; today: boolean }>) {
  const { weekday, date } = stripDay(day.day);
  return (
    <li
      aria-label={Copy.barLabel(`${weekday} ${date}`, day)}
      className="grid h-full grid-rows-[1fr_auto] justify-items-center gap-1.5"
    >
      <span className="flex w-full max-w-10 flex-col-reverse justify-start gap-0.5 self-end">
        {TONES.map(({ key, tone }) =>
          day[key] > 0 ? (
            <span
              key={key}
              className={cn('w-full rounded-[4px]', tone)}
              style={{ height: (day[key] / scale) * BAR_PX }}
            />
          ) : null,
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'grid size-7 place-items-center rounded-full text-xs tabular-nums text-muted-foreground',
          today && 'bg-primary font-semibold text-primary-foreground',
        )}
      >
        {date}
      </span>
    </li>
  );
}

function Legend({ days }: Readonly<{ days: ChartDay[] }>) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
      {TONES.map(({ key, label, tone }) => (
        <li key={key} className="flex items-center gap-2">
          <span className={cn('size-3 shrink-0 rounded-full', tone)} aria-hidden="true" />
          <span className="text-muted-foreground">{label}</span>
          <span className="font-semibold tabular-nums">
            {days.reduce((sum, day) => sum + day[key], 0)}
          </span>
        </li>
      ))}
    </ul>
  );
}
