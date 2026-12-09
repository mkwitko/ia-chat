import { formatCents } from '@/lib/money';
import { CardList, Note, Section } from '../screens/section';
import { RecoveredCopy as Copy } from './recovered-copy';
import type { ResultsView } from './results-api';
import { moneyOf, Shown } from './results-model';

interface Figure {
  count: number;
  valueCents: number;
}

interface LineProps {
  label: string;
  figure: Figure;
  minSample: number;
}

/** VEN-03 (H-161): count and value at service price; below the sample, the count alone. */
function Line({ label, figure, minSample }: Readonly<LineProps>) {
  const money = moneyOf(figure.count, figure.valueCents, minSample);
  return (
    <li className="flex min-h-11 items-center justify-between gap-4 px-4 py-2">
      <span>{label}</span>
      <span className="text-right whitespace-nowrap tabular-nums">
        <span className={money.kind === Shown.ok ? 'text-muted-foreground' : 'font-semibold'}>
          {Copy.attributionCount(figure.count)}
        </span>
        {money.kind === Shown.ok && (
          <span className="font-semibold"> · {formatCents(money.cents)}</span>
        )}
      </span>
    </li>
  );
}

export function Attribution({
  figures,
  minSample,
}: Readonly<{ figures: NonNullable<ResultsView['attribution']>; minSample: number }>) {
  return (
    <Section title={Copy.attributionTitle}>
      <CardList>
        <Line label={Copy.attributionWaitlist} figure={figures.waitlist} minSample={minSample} />
        <Line label={Copy.attributionReturned} figure={figures.returned} minSample={minSample} />
      </CardList>
      <Note>{Copy.attributionHow}</Note>
    </Section>
  );
}
