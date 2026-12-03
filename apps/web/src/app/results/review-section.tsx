import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { conversationPath } from '@/routes';
import { FailureCopy } from '../inbox/learn-copy';
import { CardList, Note, Section } from '../screens/section';
import type { QualityReview } from './quality-api';
import { QualityCopy as Copy } from './quality-copy';

// H-79 (spec 10, "Resultados › Qualidade das respostas"): score trend, top failure kinds and the
// worst conversations, from the judge's weekly grades and the professional's "Resposta errada".

const PERCENT = 100;
/** YYYY-MM-DD → DD/MM. */
const DAY_MONTH_PARTS = 2;
const dayMonth = (iso: string) => iso.split('-').reverse().slice(0, DAY_MONTH_PARTS).join('/');

export function ReviewSection({ review }: Readonly<{ review: QualityReview }>) {
  if (review.weeks.length === 0)
    return (
      <Section title={Copy.reviewTitle}>
        <Note>{Copy.reviewEmpty}</Note>
      </Section>
    );
  return (
    <Section title={Copy.reviewTitle} className="pb-10">
      <Note>{Copy.reviewHint}</Note>
      <Trend weeks={review.weeks} />
      <TopFailures items={review.topFailures} />
      <Worst items={review.worst} />
    </Section>
  );
}

function Trend({ weeks }: Readonly<{ weeks: QualityReview['weeks'] }>) {
  return (
    <ol aria-label={Copy.trendLabel} className="grid gap-2 panel p-4">
      {weeks.map((week) => {
        const percent = week.reviewed ? Math.round((week.passed / week.reviewed) * PERCENT) : 0;
        return (
          <li key={week.weekStart} className="grid gap-1">
            <div className="flex justify-between text-sm">
              <span>{Copy.weekScore(dayMonth(week.weekStart), week.passed, week.reviewed)}</span>
              <span className="font-semibold tabular-nums">{percent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${String(percent)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TopFailures({ items }: Readonly<{ items: QualityReview['topFailures'] }>) {
  return (
    <>
      <h3 className="px-4 pt-5 pb-2 font-semibold md:px-0">{Copy.topTitle}</h3>
      {items.length === 0 ? (
        <Note>{Copy.topEmpty}</Note>
      ) : (
        <CardList>
          {items.map(({ kind, count }) => (
            <li key={kind} className="flex justify-between gap-3 px-4 py-3">
              <span>{FailureCopy[kind]}</span>
              <span className="text-sm text-muted-foreground">{Copy.times(count)}</span>
            </li>
          ))}
        </CardList>
      )}
    </>
  );
}

function Worst({ items }: Readonly<{ items: QualityReview['worst'] }>) {
  if (items.length === 0) return null;
  return (
    <>
      <h3 className="px-4 pt-5 pb-2 font-semibold md:px-0">{Copy.worstTitle}</h3>
      <CardList>
        {items.map((item) => (
          <li key={item.conversationId}>
            <Link
              to={conversationPath(item.conversationId)}
              className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-muted"
            >
              <span className="grid gap-0.5">
                <span className="font-medium">{item.name ?? Copy.noName}</span>
                <span className="text-sm text-muted-foreground">
                  {item.failures.map((kind) => FailureCopy[kind]).join(' · ')}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </CardList>
    </>
  );
}
