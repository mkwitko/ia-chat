import { Collapse } from '@/components/ui/collapse';
import { useId } from 'react';
import { formatCents } from '@/lib/money';
import { CardList, Note, Section } from '../screens/section';
import { RecoveredCopy as Copy } from './recovered-copy';
import { feeComparison, moneyOf, Shown } from './results-model';

export interface RecoveredFigure {
  count: number;
  valueCents: number;
  afterHours: number;
  /** VEN-02: the plan's monthly fee; null for a courtesy account or a period that is not a month. */
  feeCents: number | null;
  minSample: number;
}

/**
 * "Dinheiro recuperado": the sum with the count behind it, or "Ainda sem dados" in plain text
 * below the sample. The formula is one tap away ("Como calculamos").
 */
export function RecoveredCard({
  title,
  figure,
}: Readonly<{ title: string; figure: RecoveredFigure }>) {
  const headingId = useId();
  const money = moneyOf(figure.count, figure.valueCents, figure.minSample);
  const isOk = money.kind === Shown.ok;
  const fee = feeComparison(money, figure.feeCents);
  return (
    <section aria-labelledby={headingId} className="pb-6">
      <div className="grid gap-1 panel px-4 py-4 md:px-5 md:py-5">
        <h2 id={headingId} className="text-sm text-muted-foreground">
          {title}
        </h2>
        <p
          className={
            isOk
              ? 'text-2xl font-semibold tabular-nums'
              : 'py-1 text-base font-medium text-muted-foreground'
          }
        >
          {isOk ? formatCents(money.cents) : Copy.noData}
        </p>
        <p className="text-sm">
          {isOk ? Copy.basis(figure.count) : Copy.missing(figure.count, figure.minSample)}
          {isOk && figure.afterHours > 0 && ` ${Copy.afterHours(figure.afterHours)}`}
        </p>
        {fee && (
          <p className="text-sm font-medium">
            {Copy.vsFee(formatCents(fee.valueCents), formatCents(fee.feeCents))}
          </p>
        )}
        <HowWeCount withFee={fee !== null} />
      </div>
    </section>
  );
}

function HowWeCount({ withFee }: Readonly<{ withFee: boolean }>) {
  return (
    <Collapse
      className="mt-1 text-sm"
      summaryClassName="w-fit justify-start gap-1 min-h-11 font-medium underline-offset-4 hover:underline [&>svg]:size-4"
      summary={Copy.howTitle}
    >
      <div className="grid max-w-prose gap-2 pb-1 text-muted-foreground">
        <p>{Copy.how}</p>
        <p>{Copy.howAfterHours}</p>
        {withFee && <p>{Copy.howFee}</p>}
      </div>
    </Collapse>
  );
}

export interface RecoveredWeek {
  week: string;
  count: number;
  valueCents: number;
}

/**
 * Resultados: the same figure week by week (local Monday). The sums show only when the period
 * total does (`withMoney`); below the sample, the counts alone.
 */
export function RecoveredWeeks({
  weeks,
  withMoney,
}: Readonly<{ weeks: RecoveredWeek[]; withMoney: boolean }>) {
  return (
    <Section title={Copy.weeksTitle}>
      {weeks.length === 0 ? (
        <Note>{Copy.weeksEmpty}</Note>
      ) : (
        <CardList>
          {weeks.map((row) => (
            <li
              key={row.week}
              className="flex min-h-11 items-center justify-between gap-4 px-4 py-2"
            >
              <span>{Copy.week(row.week)}</span>
              <span className="text-right whitespace-nowrap tabular-nums">
                <span className={withMoney ? 'text-muted-foreground' : 'font-semibold'}>
                  {Copy.weekCount(row.count)}
                </span>
                {withMoney && (
                  <span className="font-semibold"> · {formatCents(row.valueCents)}</span>
                )}
              </span>
            </li>
          ))}
        </CardList>
      )}
    </Section>
  );
}
