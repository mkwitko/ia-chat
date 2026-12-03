import { CalendarCheck } from 'lucide-react';
import { Link } from 'react-router';
import { RevealItem } from '@/components/ui/reveal';
import { Route } from '@/routes';
import { useCanSeeResults } from '../results/results-access';
import { timeLabel } from '../agenda/agenda-dates';
import { appointmentStateLabel } from '../customers/customers-labels';
import { Section } from '../screens/section';
import { HomeCopy as Copy } from './home-copy';
import type { HomeView } from './home-api';

// Today as a stack of soft cards: the time in its own tile, then who and what (DESIGN.md, "Início").
const TODAY_CARD =
  'flex min-h-[72px] items-center gap-3 rounded-2xl bg-card p-3 shadow-card transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

export const NEW_BOOKING_PATH = `${Route.agenda}?novo=1`;

function TodayEmpty() {
  return (
    <div className="mx-4 grid justify-items-center gap-3 rounded-2xl bg-card p-5 text-center shadow-card md:mx-0 md:p-6">
      <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <CalendarCheck className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-muted-foreground">{Copy.todayEmpty}</p>
    </div>
  );
}

/** Today's appointments, in the tenant's timezone. */
export function TodaySection({ home }: Readonly<{ home: HomeView }>) {
  // Same as Agenda: past ones nobody marked stay listed, as "Já passou" (the buttons are above).
  const upcoming = home.today;
  return (
    <Section title={Copy.todayHeading} className="@container">
      {upcoming.length === 0 && <TodayEmpty />}
      {upcoming.length > 0 && (
        // Two columns once the track is wide enough (the wide column on a big screen), else one.
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 px-4 md:px-0 @2xl:grid-cols-2">
          {upcoming.map((item, index) => (
            <RevealItem key={item.id} index={index}>
              <Link to={Route.agenda} className={TODAY_CARD}>
                <span className="grid h-12 w-16 shrink-0 place-items-center rounded-xl bg-muted font-semibold tabular-nums">
                  {timeLabel(item.startsAt, home.timezone)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {item.patientName ?? Copy.noPatient}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {item.serviceName} · {appointmentStateLabel(item)}
                  </span>
                </span>
              </Link>
            </RevealItem>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Início's one way to the rest of the month (Resultados). */
export function ResultsLink() {
  if (!useCanSeeResults()) return null;
  return (
    <Link
      to={Route.results}
      className="mx-4 mt-6 flex min-h-11 w-fit items-center gap-1 font-semibold underline underline-offset-4 md:mx-0"
    >
      {Copy.seeResults}
    </Link>
  );
}
