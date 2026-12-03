import { UserCheck } from 'lucide-react';
import { useState } from 'react';
import { CardSkeleton } from '@/components/ui/skeleton';
import { dateFormat } from '@/i18n/locale';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { ChoicePills } from '../screens/choice-pills';
import { EditorScreen } from '../screens/editor-screen';
import { IconEmptyState } from '../screens/empty-state';
import { RiseItem } from '../screens/rise';
import { notifySaveError } from '../setup/feedback';
import { formatPhone } from '../customers/customer-format';
import {
  useReactivation,
  useSaveReactivationDays,
  type ReactivationCandidate,
  type ReactivationView,
} from './reactivation-api';
import { ReactivationCopy as Copy } from './reactivation-copy';
import { SendBar } from './reactivation-send';

const DAYS_SHORT = 60;
const DAYS_USUAL = 90;
const DAYS_LONG = 180;
const DAY_CHOICES = [DAYS_SHORT, DAYS_USUAL, DAYS_LONG];
const DATE = dateFormat({ day: '2-digit', month: '2-digit', year: 'numeric' });

/** H-57 (spec 10): who stopped coming, for the owner to review and send. Never automatic. */
export function ReactivationScreen() {
  const view = useReactivation();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.customers, label: Copy.back }}
    >
      {view.isPending && <CardSkeleton />}
      {view.isError && <LoadError message={Copy.loadFailed} onRetry={() => void view.refetch()} />}
      {view.data && <Content view={view.data} />}
    </EditorScreen>
  );
}

function Content({ view }: Readonly<{ view: ReactivationView }>) {
  const save = useSaveReactivationDays();
  return (
    <div className="grid gap-4">
      <ChoicePills
        name="reactivation-days"
        legend={Copy.daysLegend}
        options={DAY_CHOICES.map((days) => ({ value: days, label: Copy.days(days) }))}
        value={view.inactiveDays}
        onChange={(days) => {
          save.mutate(days, { onError: notifySaveError });
        }}
      />
      {view.candidates.length === 0 ? (
        <IconEmptyState icon={UserCheck} title={Copy.empty} />
      ) : (
        <Review view={view} />
      )}
    </div>
  );
}

/** Everyone starts marked; the owner unmarks (the unmarked survive a reload of the list). */
function useMarks(candidates: readonly ReactivationCandidate[]) {
  const [unmarked, setUnmarked] = useState<ReadonlySet<string>>(new Set());
  const marked = candidates.filter((candidate) => !unmarked.has(candidate.id));
  const toggle = (id: string) => {
    setUnmarked((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const toggleAll = () => {
    setUnmarked(marked.length > 0 ? new Set(candidates.map((c) => c.id)) : new Set());
  };
  return { marked, isMarked: (id: string) => !unmarked.has(id), toggle, toggleAll };
}

/** The list to review, then the cost and the send. */
function Review({ view }: Readonly<{ view: ReactivationView }>) {
  const marks = useMarks(view.candidates);
  return (
    <>
      <button
        type="button"
        className="min-h-11 w-fit text-sm font-medium underline underline-offset-4"
        onClick={marks.toggleAll}
      >
        {marks.marked.length > 0 ? Copy.selectNone : Copy.selectAll}
      </button>
      <ul className="grid gap-2">
        {view.candidates.map((candidate, index) => (
          <RiseItem key={candidate.id} index={index}>
            <Row
              candidate={candidate}
              checked={marks.isMarked(candidate.id)}
              onToggle={() => {
                marks.toggle(candidate.id);
              }}
            />
          </RiseItem>
        ))}
      </ul>
      {view.candidates.length >= view.limit && (
        <p className="text-sm text-muted-foreground">{Copy.cap(view.limit)}</p>
      )}
      <SendBar view={view} ids={marks.marked.map((candidate) => candidate.id)} />
    </>
  );
}

function Row({
  candidate,
  checked,
  onToggle,
}: Readonly<{ candidate: ReactivationCandidate; checked: boolean; onToggle: () => void }>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-card p-3.5 shadow-card transition-colors hover:bg-muted/60">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-primary"
        checked={checked}
        onChange={onToggle}
      />
      <span className="grid gap-0.5">
        <span className="font-medium">{candidate.name ?? Copy.unnamed}</span>
        <span className="text-sm text-muted-foreground">
          {candidate.phone && (
            <span className="tabular-nums">{formatPhone(candidate.phone)} · </span>
          )}
          {Copy.lastVisit(DATE.format(new Date(candidate.lastVisitAt)))}
        </span>
      </span>
    </label>
  );
}
