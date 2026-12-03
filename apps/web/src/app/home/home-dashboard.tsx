import { Metric } from '../results/metric';
import { Period, useResults, type ResultsView } from '../results/results-api';
import { WhoAnsweredCard } from '../results/results-charts';
import { durationOf, rateOf, Shown } from '../results/results-model';
import { ResultsCopy } from '../results/results-copy';
import { useCanSeeResults } from '../results/results-access';
import { Section } from '../screens/section';
import { AgendaChart } from './agenda-chart';
import { HomeCopy } from './home-copy';

const Copy = HomeCopy.dashboard;

/**
 * Spec 10, "Início" (owner, 02/12/2026; round 7, 03/12/2026): the two weeks around today as bars,
 * the month in four numbers (a row that slides sideways on the phone) and, on the computer, who
 * answered. Hidden while the month is empty. Not for the receptionist.
 */
export function HomeDashboard({ timezone }: Readonly<{ timezone: string }>) {
  const canSeeResults = useCanSeeResults();
  const month = useResults(Period.month).data;
  const last = useResults(Period.lastMonth).data;
  if (!canSeeResults || !month || isEmptyMonth(month)) return null;
  return (
    <Section title={Copy.label}>
      <div className="grid gap-6">
        {/* Fourteen bars are too thin on the phone: there the month's numbers are the summary. */}
        <div className="min-w-0 empty:hidden max-md:hidden">
          <AgendaChart timezone={timezone} />
        </div>
        <MonthNumbers month={month} last={last} />
        <div className="min-w-0 empty:hidden max-md:hidden">
          <WhoAnsweredCard results={month} />
        </div>
      </div>
    </Section>
  );
}

/** A month with nothing in it shows nothing: zeros only read as "broken" (owner, 03/12/2026). */
const isEmptyMonth = (month: ResultsView) =>
  month.conversations === 0 && month.appointments.booked === 0;

function MonthNumbers({
  month,
  last,
}: Readonly<{ month: ResultsView; last: ResultsView | undefined }>) {
  const { attended, noShow } = month.attendance;
  const faltas = rateOf(noShow, attended + noShow, month.minSample);
  const response = durationOf(
    month.firstResponse.medianSeconds,
    month.firstResponse.sample,
    month.minSample,
  );
  const insufficient = ResultsCopy.insufficient;
  return (
    // Phone: one card and a bit of the next, snapping, so the row reads as "slide for more".
    <ul className="panel flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&>li]:min-w-[70%] [&>li]:snap-start md:grid md:grid-cols-2 md:overflow-hidden md:[&>li]:min-w-0 xl:grid-cols-4">
      <Metric
        title={Copy.conversations}
        value={String(month.conversations)}
        note={last && Copy.lastMonth(last.conversations)}
      />
      <Metric
        title={Copy.booked}
        value={String(month.appointments.booked)}
        note={last && Copy.lastMonth(last.appointments.booked)}
      />
      <Metric
        title={Copy.noShowTitle}
        value={faltas.kind === Shown.ok ? `${String(faltas.percent)}%` : insufficient}
        missing={faltas.kind !== Shown.ok}
        note={Copy.noShowCounts(noShow, attended + noShow)}
      />
      <Metric
        title={Copy.firstResponse}
        value={response.kind === Shown.ok ? response.label : insufficient}
        missing={response.kind !== Shown.ok}
        note={response.kind === Shown.ok ? Copy.firstResponseNote : Copy.sample(response.sample)}
      />
    </ul>
  );
}
