import { ChevronRight, MessageCircleQuestion } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { Screen } from '../screens/screen';
import { CardList, Section } from '../screens/section';
import { AreaField } from '../setup/fields';
import { AnswerView } from './answer-view';
import { InsightQuery, useAskInsight, useInsight, type Answered } from './insights-api';
import { InsightCopy as Copy } from './insights-copy';
import { Period } from './results-api';
import { ResultsCopy } from './results-copy';

// JOR-06 (H-133), `/resultados/perguntar`: one task per screen. First the question (typed or
// tapped), then only the answer, with a way back to ask another.

const ROWS = 2;
const MAX_LENGTH = 300;
const QUESTIONS = Object.values(InsightQuery);
/** Answers about right now or the next days: the period does not apply. */
const TIMELESS: ReadonlySet<InsightQuery> = new Set([
  InsightQuery.awaitingReply,
  InsightQuery.emptySlotsNextWeek,
]);

interface Pick {
  queryId: InsightQuery;
  period: Period;
}

/** The link at the top of Resultados. */
export function AskLink() {
  return (
    <Link
      to={Route.resultsAsk}
      className="mx-4 mt-4 flex min-h-11 items-center justify-between gap-3 rounded-xl bg-card px-4 text-sm font-medium shadow-card md:mx-0"
    >
      <span className="flex items-center gap-3">
        <MessageCircleQuestion className="size-4 text-jade-ink" aria-hidden="true" />
        {Copy.link}
      </span>
      <ChevronRight className="size-4" aria-hidden="true" />
    </Link>
  );
}

/** H-170: the digest links here with the question already chosen (`?pergunta=price_no_booking`). */
const QUESTION_PARAM = 'pergunta';
const questionOf = (value: string | null): Pick | null => {
  const queryId = QUESTIONS.find((id) => id === value);
  return queryId ? { queryId, period: Period.month } : null;
};

export function AskScreen() {
  const [params] = useSearchParams();
  const [pick, setPick] = useState<Pick | null>(() => questionOf(params.get(QUESTION_PARAM)));
  const [text, setText] = useState('');
  const ask = useAskInsight();
  const asked = ask.data?.understood ? ask.data : null;
  const reset = () => {
    setPick(null);
    ask.reset();
  };
  return (
    <Screen back={{ to: Route.results, label: Copy.back }} title={Copy.title} hint={Copy.hint}>
      {asked || pick ? (
        <AnswerCard asked={asked} pick={pick} onAgain={reset} />
      ) : (
        <div className="grid gap-2 pb-10">
          <AskForm
            text={text}
            onChange={setText}
            pending={ask.isPending}
            onSend={() => {
              ask.mutate(text.trim());
            }}
          />
          {ask.isError && <p className="px-4 text-sm text-danger md:px-0">{Copy.failed}</p>}
          {ask.data && !ask.data.understood && (
            <p className="px-4 text-sm font-medium md:px-0" aria-live="polite">
              {Copy.notUnderstood}
            </p>
          )}
          <QuestionList
            onPick={(queryId) => {
              setPick({ queryId, period: Period.month });
            }}
          />
        </div>
      )}
    </Screen>
  );
}

interface FormProps {
  text: string;
  onChange: (text: string) => void;
  pending: boolean;
  onSend: () => void;
}

function AskForm({ text, onChange, pending, onSend }: Readonly<FormProps>) {
  return (
    <form
      className="panel grid gap-3 rounded-2xl bg-card p-5 shadow-card md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <AreaField
        id="insight-question"
        label={Copy.askLabel}
        hint={Copy.askHint}
        value={text}
        rows={ROWS}
        maxLength={MAX_LENGTH}
        placeholder={Copy.askPlaceholder}
        onChange={onChange}
      />
      <div>
        <Button type="submit" pending={pending} disabled={text.trim().length === 0}>
          {Copy.ask}
        </Button>
      </div>
    </form>
  );
}

function QuestionList({ onPick }: Readonly<{ onPick: (queryId: InsightQuery) => void }>) {
  return (
    <Section title={Copy.orPick}>
      <CardList>
        {QUESTIONS.map((queryId) => (
          <li key={queryId}>
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
              onClick={() => {
                onPick(queryId);
              }}
            >
              <span className="text-pretty">{Copy.question[queryId]}</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </li>
        ))}
      </CardList>
    </Section>
  );
}

interface AnswerProps {
  asked: Answered | null;
  pick: Pick | null;
  onAgain: () => void;
}

/** The answer alone, its question and period on top, and "another question" below. */
function AnswerCard({ asked, pick, onAgain }: Readonly<AnswerProps>) {
  const fetched = useInsight(asked ? null : pick);
  const shown = asked ?? fetched.data;
  return (
    <div className="grid gap-4 pt-2 pb-10">
      {fetched.isPending && !asked && <CardSkeleton />}
      {fetched.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void fetched.refetch()} />
      )}
      {shown && (
        <section className="panel grid gap-4 rounded-2xl bg-card p-5 shadow-card md:p-6">
          <h2 className="text-sm text-muted-foreground">
            {Copy.question[shown.answer.queryId]}
            {!TIMELESS.has(shown.answer.queryId) && ` · ${ResultsCopy.periods[shown.period]}`}
          </h2>
          <AnswerView answer={shown.answer} />
        </section>
      )}
      <div className="px-4 md:px-0">
        <Button variant="outline" onClick={onAgain}>
          {Copy.again}
        </Button>
      </div>
    </div>
  );
}
